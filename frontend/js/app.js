const APPSCRIPT_URL = 'https://script.google.com/macros/s/AKfycbxuWL-es4MslvOaiIINEODa4juqONrtQhiunUw0ar1NnTbjq8Fd4XSSBz-tN9t204w2/exec';

const monthNames = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

const PRICING_TABLE = {
  "Gym only": {
    "Gents": { "1 month": 1200, "3 months": 3300, "6 months": 6000, "1 year": 10800 },
    "Women & Children": { "1 month": 1000, "3 months": 2700, "6 months": 4800, "1 year": 8400 }
  },
  "Cardio + Gym": {
    "Gents": { "1 month": 1500, "3 months": 4200, "6 months": 7800, "1 year": 14400 },
    "Women & Children": { "1 month": 1300, "3 months": 3600, "6 months": 6600, "1 year": 12000 }
  }
};

const entryTypeSelect = document.getElementById('entryType');
const generatorContainer = document.getElementById('generatorContainer');
const formTitle = document.getElementById('formTitle');
const gapStatusWrapper = document.getElementById('gapStatusWrapper');
const gapStatusSelect = document.getElementById('gapStatus');

const unifiedForm = document.getElementById('unifiedForm');
const appIdInput = document.getElementById('appId');
const appIdStatus = document.getElementById('appIdStatus');
const nameInput = document.getElementById('name');
const emailInput = document.getElementById('email');
const packageSelect = document.getElementById('package');
const categorySelect = document.getElementById('category');
const durationSelect = document.getElementById('duration');
const startDateInput = document.getElementById('startDate');
const offerSelect = document.getElementById('offerSelect');
const offerHint = document.getElementById('offerHint');
const packageFeesInput = document.getElementById('packageFees');
const offerDiscountInput = document.getElementById('offerDiscount');
const discountInput = document.getElementById('discount');
const finalAmountInput = document.getElementById('finalAmount');
const paymentModeSelect = document.getElementById('paymentMode');
const createdBySelect = document.getElementById('createdBy');
const splitSection = document.getElementById('splitSection');
const cashAmountInput = document.getElementById('cashAmount');
const onlineAmountInput = document.getElementById('onlineAmount');

const sumPackageFees = document.getElementById('sumPackageFees');
const sumOfferDiscount = document.getElementById('sumOfferDiscount');
const sumDiscount = document.getElementById('sumDiscount');
const sumFinalAmount = document.getElementById('sumFinalAmount');
const sumCash = document.getElementById('sumCash');
const sumOnline = document.getElementById('sumOnline');

let isManualFinalAmount = false;
let allActiveOffers = [];

function matchesFilter(offerValue, selectedValue) {
  const oVal = String(offerValue || 'All').trim().toLowerCase();
  if (oVal === 'all' || oVal === '') return true;
  if (!selectedValue) return false;
  return oVal === String(selectedValue).trim().toLowerCase();
}

// Smart 3-Tab Lookup + Full Last Plan Auto-Fill
async function lookupMemberByAppId() {
  const id = appIdInput.value.trim();
  if (!id) { appIdStatus.textContent = ''; return; }

  appIdStatus.textContent = 'Checking...';
  appIdStatus.style.color = '#9ca3af';

  try {
    const res = await fetch(`${APPSCRIPT_URL}?action=getMember&appId=${encodeURIComponent(id)}`);
    const json = await res.json();

    if ((json.status === 'found' || json.status === 'success') && json.member) {
      const m = json.member;
      if (m.name) nameInput.value = m.name;
      if (m.email) emailInput.value = m.email;
      if (m.package) packageSelect.value = m.package;
      if (m.category) categorySelect.value = m.category;
      if (m.duration) durationSelect.value = m.duration;

      appIdStatus.textContent = `✓ Found: ${m.name || id}`;
      appIdStatus.style.color = '#4ade80';

      autoFillPackageFees();
    } else {
      appIdStatus.textContent = 'New App ID';
      appIdStatus.style.color = '#fbbf24';
    }
  } catch (err) {
    appIdStatus.textContent = '';
  }
}

appIdInput.addEventListener('blur', lookupMemberByAppId);
appIdInput.addEventListener('change', lookupMemberByAppId);

// Load Active Offers
async function loadActiveOffers() {
  try {
    const res = await fetch(`${APPSCRIPT_URL}?action=getOffers`);
    const json = await res.json();
    if (json.status === 'success' && Array.isArray(json.offers)) {
      allActiveOffers = json.offers;
      populateOffersDropdown();
    }
  } catch (err) {
    console.warn('Could not load offers:', err);
  }
}

function populateOffersDropdown() {
  const entryType = entryTypeSelect.value;
  const pkg = packageSelect.value;
  const cat = categorySelect.value;
  const dur = durationSelect.value;

  const previousOffer = offerSelect.value;
  offerSelect.innerHTML = '<option value="">No Offer</option>';
  offerHint.textContent = '';

  const filtered = allActiveOffers.filter(o =>
    matchesFilter(o.appliesTo, entryType) &&
    matchesFilter(o.package, pkg) &&
    matchesFilter(o.category, cat) &&
    matchesFilter(o.duration, dur)
  );

  filtered.forEach(o => {
    const label = String(o.type).includes('%')
      ? `${o.name} (${o.value}% OFF)`
      : `${o.name} (₹${o.value} OFF)`;
    const opt = document.createElement('option');
    opt.value = o.name;
    opt.textContent = label;
    opt.dataset.type = o.type;
    opt.dataset.value = o.value;
    offerSelect.appendChild(opt);
  });

  const stillValid = Array.from(offerSelect.options).some(opt => opt.value === previousOffer && previousOffer !== '');
  if (stillValid) {
    offerSelect.value = previousOffer;
    applySelectedOffer();
  } else {
    offerSelect.value = '';
    offerDiscountInput.value = 0;
    recalculateFinalAmount();
  }
}

function applySelectedOffer() {
  const selectedOpt = offerSelect.options[offerSelect.selectedIndex];
  const fees = parseFloat(packageFeesInput.value) || 0;

  if (!selectedOpt || !selectedOpt.value) {
    offerHint.textContent = '';
    offerDiscountInput.value = 0;
    isManualFinalAmount = false;
    recalculateFinalAmount();
    return;
  }

  const type = selectedOpt.dataset.type || '';
  const val = parseFloat(selectedOpt.dataset.value) || 0;
  let computedOfferDiscount = 0;

  if (type.includes('%')) {
    computedOfferDiscount = Math.round((fees * val) / 100);
    offerHint.textContent = `Offer Applied: ${val}% off ₹${fees} = -₹${computedOfferDiscount}`;
  } else {
    computedOfferDiscount = Math.min(val, fees);
    offerHint.textContent = `Offer Applied: Flat -₹${computedOfferDiscount}`;
  }

  offerDiscountInput.value = computedOfferDiscount;
  isManualFinalAmount = false;
  recalculateFinalAmount();
}

offerSelect.addEventListener('change', applySelectedOffer);

entryTypeSelect.addEventListener('change', () => {
  const mode = entryTypeSelect.value;
  generatorContainer.style.display = 'block';
  unifiedForm.reset();
  appIdStatus.textContent = '';
  offerDiscountInput.value = 0;
  splitSection.style.display = 'none';
  isManualFinalAmount = false;
  populateOffersDropdown();
  updateLiveSummary();

  if (mode === 'New') {
    formTitle.textContent = '✨ New Member Admission Form';
    gapStatusWrapper.style.display = 'none';
    gapStatusSelect.required = false;
    gapStatusSelect.value = '';
  } else {
    formTitle.textContent = '🔄 Renew Member Form';
    gapStatusWrapper.style.display = 'block';
    gapStatusSelect.required = true;
  }
});

function autoFillPackageFees() {
  const pkg = packageSelect.value;
  const cat = categorySelect.value;
  const dur = durationSelect.value;

  if (pkg && cat && dur && PRICING_TABLE[pkg] && PRICING_TABLE[pkg][cat]) {
    packageFeesInput.value = PRICING_TABLE[pkg][cat][dur] || 0;
    isManualFinalAmount = false;
    applySelectedOffer();
  }
  populateOffersDropdown();
}

packageSelect.addEventListener('change', autoFillPackageFees);
categorySelect.addEventListener('change', autoFillPackageFees);
durationSelect.addEventListener('change', autoFillPackageFees);

function formatWordDate(dateString) {
  if (!dateString) return '';
  const parts = dateString.split('-');
  const month = monthNames[parseInt(parts[1], 10) - 1];
  return `${String(parseInt(parts[2], 10)).padStart(2, '0')} ${month} ${parts[0]}`;
}

function getFormattedTimestamp() {
  const now = new Date();
  const day = String(now.getDate()).padStart(2, '0');
  const month = monthNames[now.getMonth()];
  const year = now.getFullYear();
  let hours = now.getHours();
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${day} ${month} ${year} ${String(hours).padStart(2, '0')}:${minutes} ${ampm}`;
}

function recalculateFinalAmount() {
  const fees = parseFloat(packageFeesInput.value) || 0;
  const offerDisc = parseFloat(offerDiscountInput.value) || 0;
  const manualDisc = parseFloat(discountInput.value) || 0;

  if (!isManualFinalAmount) {
    finalAmountInput.value = Math.max(0, fees - offerDisc - manualDisc);
  }
  recalculateSplitPayment();
  updateLiveSummary();
}

packageFeesInput.addEventListener('input', () => {
  isManualFinalAmount = false;
  if (offerSelect.value) applySelectedOffer();
  else recalculateFinalAmount();
});

discountInput.addEventListener('input', () => {
  isManualFinalAmount = false;
  recalculateFinalAmount();
});

finalAmountInput.addEventListener('input', () => {
  isManualFinalAmount = true;
  recalculateSplitPayment();
  updateLiveSummary();
});

function recalculateSplitPayment() {
  const mode = paymentModeSelect.value;
  const finalAmt = parseFloat(finalAmountInput.value) || 0;

  if (mode === 'Cash') {
    splitSection.style.display = 'none';
    cashAmountInput.value = finalAmt;
    onlineAmountInput.value = 0;
  } else if (mode === 'Online') {
    splitSection.style.display = 'none';
    cashAmountInput.value = 0;
    onlineAmountInput.value = finalAmt;
  } else if (mode === 'Cash + Online') {
    splitSection.style.display = 'block';
    const currentCash = parseFloat(cashAmountInput.value) || 0;
    onlineAmountInput.value = Math.max(0, finalAmt - currentCash);
  } else {
    splitSection.style.display = 'none';
  }
  updateLiveSummary();
}

paymentModeSelect.addEventListener('change', recalculateSplitPayment);

cashAmountInput.addEventListener('input', () => {
  const finalAmt = parseFloat(finalAmountInput.value) || 0;
  const cash = parseFloat(cashAmountInput.value) || 0;
  onlineAmountInput.value = Math.max(0, finalAmt - cash);
  updateLiveSummary();
});

onlineAmountInput.addEventListener('input', updateLiveSummary);

function updateLiveSummary() {
  sumPackageFees.textContent = `₹${parseFloat(packageFeesInput.value) || 0}`;
  sumOfferDiscount.textContent = `-₹${parseFloat(offerDiscountInput.value) || 0}`;
  sumDiscount.textContent = `-₹${parseFloat(discountInput.value) || 0}`;
  sumFinalAmount.textContent = `₹${parseFloat(finalAmountInput.value) || 0}`;
  sumCash.textContent = `₹${parseFloat(cashAmountInput.value) || 0}`;
  sumOnline.textContent = `₹${parseFloat(onlineAmountInput.value) || 0}`;
}

document.getElementById('resetBtn').addEventListener('click', () => {
  unifiedForm.reset();
  appIdStatus.textContent = '';
  offerHint.textContent = '';
  offerDiscountInput.value = 0;
  splitSection.style.display = 'none';
  isManualFinalAmount = false;
  populateOffersDropdown();
  updateLiveSummary();
});

function buildSingleEntryMessage(item) {
  const isNew = item.entryType === 'New';
  let text = isNew
    ? `✨ *REBORN FITNESS CLUB - NEW ADMISSION ENTRY* ✨\n`
    : `🔄 *REBORN FITNESS CLUB - RENEW MEMBER ENTRY* 🔄\n`;

  text += `━━━━━━━━━━━━━━━━━━━━━\n`;
  text += `🆔 *App ID:* ${item.appId}\n`;
  text += `👤 *Member Name:* ${item.name.toUpperCase()}\n`;
  text += `📧 *Email:* ${item.email}\n`;
  text += `📦 *Package:* ${item.package} (${item.category})\n`;
  text += `⏳ *Duration:* ${item.duration}\n`;
  text += `📅 *Start Date:* ${item.startDate}\n`;
  if (!isNew) text += `⏸️ *Gap Tha Ya Nhi:* ${item.gapStatus}\n`;
  text += `🏷️ *Package Fees:* ₹${item.packageFees}\n`;
  if (item.offerDiscount > 0) {
    text += `🎉 *Offer Discount (${item.offerApplied}):* -₹${item.offerDiscount}\n`;
  }
  if (item.manualDiscount > 0) {
    text += `✂️ *Extra Discount:* -₹${item.manualDiscount}\n`;
  }
  text += `💳 *Final Paid:* *₹${item.finalAmount}* (${item.paymentMode})\n`;
    if (item.balanceDue > 0) {
    text += `⏳ *Balance Due:* *₹${item.balanceDue}*\n`;
  }

  if (item.paymentMode === 'Cash + Online') {
    text += `   ├ 💵 Cash: ₹${item.cashAmount}\n`;
    text += `   └ 📱 Online: ₹${item.onlineAmount}\n`;
  }
  text += `✍️ *Entry Done By:* ${item.createdBy}\n`;
  text += `🕒 *Timestamp:* ${item.timestamp}\n`;
  text += `━━━━━━━━━━━━━━━━━━━━━\n`;
  text += `_Reborn Operations Hub_`;
  return text;
}

unifiedForm.addEventListener('submit', function (e) {
  e.preventDefault();

  const entryType = entryTypeSelect.value;
  if (!entryType) { alert('Please select Renew or New Member first.'); return; }

  const mode = paymentModeSelect.value;
  const finalAmount = parseFloat(finalAmountInput.value) || 0;
  let cash = 0, online = 0;

  if (mode === 'Cash') cash = finalAmount;
  else if (mode === 'Online') online = finalAmount;
  else if (mode === 'Cash + Online') {
    cash = parseFloat(cashAmountInput.value) || 0;
    online = parseFloat(onlineAmountInput.value) || 0;
  }

  const offerDisc = parseFloat(offerDiscountInput.value) || 0;
  const manualDisc = parseFloat(discountInput.value) || 0;

    const balanceDue = Math.max(0, (parseFloat(packageFeesInput.value) || 0) - offerDisc - manualDisc - finalAmount);


  const singleEntry = {
    entryType: entryType,
    appId: appIdInput.value.trim(),
    name: nameInput.value.trim(),
    email: emailInput.value.trim(),
    package: packageSelect.value,
    category: categorySelect.value,
    duration: durationSelect.value,
    startDate: formatWordDate(startDateInput.value),
    gapStatus: entryType === 'Renew' ? gapStatusSelect.value : '',
    packageFees: parseFloat(packageFeesInput.value) || 0,
    offerApplied: offerSelect.value || 'None',
    offerDiscount: offerDisc,
    manualDiscount: manualDisc,
    discount: offerDisc + manualDisc,
    finalAmount: finalAmount,
        balanceDue: balanceDue,

    paymentMode: mode,
    cashAmount: cash,
    onlineAmount: online,
    timestamp: getFormattedTimestamp(),
    createdBy: createdBySelect.value
  };

  fetch(APPSCRIPT_URL, {
    method: 'POST',
    mode: 'no-cors',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(singleEntry)
  }).catch(err => console.error('Sheet sync error:', err));

  const message = buildSingleEntryMessage(singleEntry);
  window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(message)}`, '_blank');

  unifiedForm.reset();
  appIdStatus.textContent = '';
  offerHint.textContent = '';
  offerDiscountInput.value = 0;
  splitSection.style.display = 'none';
  isManualFinalAmount = false;
  populateOffersDropdown();
  updateLiveSummary();
});

loadActiveOffers();


const STREAK_RULES = {
  '1 month': 26,
  '3 months': 78,
  '6 months': 156,
  '1 year': 312
};

let memberStreakData = { currentStreak: 0, unlockedPlans: {} };

async function checkMemberStreakForPortal(appId) {
  const hint = document.getElementById('streakHint');
  if (!hint) return;
  if (!appId) {
    hint.textContent = '';
    memberStreakData = { currentStreak: 0, unlockedPlans: {} };
    updateStreakOfferLock();
    return;
  }
  hint.textContent = 'Checking streak...';
  try {
    const apiBase = (typeof API_URL !== 'undefined') ? API_URL
      : 'https://script.google.com/macros/s/AKfycbxuWL-es4MslvOaiIINEODa4juqONrtQhiunUw0ar1NnTbjq8Fd4XSSBz-tN9t204w2/exec';
    const res = await fetch(`${apiBase}?action=getMemberStreak&appId=${encodeURIComponent(appId)}`);
    const data = await res.json();
    if (data.status === 'success') {
      memberStreakData = data;
      updateStreakOfferLock();
    }
  } catch (e) {
    hint.textContent = '';
  }
}

function updateStreakOfferLock() {
  const offerSel = document.getElementById('offerSelect');
  const durSel = document.getElementById('duration') || document.getElementById('durationSelect');
  const hint = document.getElementById('streakHint');
  if (!offerSel || !durSel || !hint) return;

  const selectedDur = String(durSel.value || '').trim().toLowerCase();
  const reqDays = STREAK_RULES[selectedDur] || 26;
  const cur = memberStreakData.currentStreak || 0;
  const isUnlocked = cur >= reqDays;

  Array.from(offerSel.options).forEach(opt => {
    if (opt.text.toLowerCase().includes('streak')) {
      opt.disabled = !isUnlocked;
      if (!isUnlocked && offerSel.value === opt.value) {
        offerSel.value = '';
      }
      opt.textContent = isUnlocked
        ? 'Streak Reward (Same Package) — UNLOCKED ✅'
        : `Streak Reward (${durSel.value || 'Plan'}) — Locked (${reqDays - cur}d left)`;
    }
  });

  if (isUnlocked) {
    hint.style.color = '#4ade80';
    hint.textContent = `🔥 Streak: ${cur} din • ${durSel.value} ke liye 25% OFF UNLOCKED!`;
  } else {
    hint.style.color = '#fbbf24';
    hint.textContent = `🔥 Streak: ${cur} din • ${durSel.value || 'is plan'} unlock hone mein ${reqDays - cur} din baki hain.`;
  }
}

// ---------- AUTO-CONNECT STREAK CHECK (NO NEED TO EDIT ABOVE CODE) ----------
document.addEventListener('DOMContentLoaded', () => {
  const appIdInput = document.getElementById('appId') || document.getElementById('searchAppId') || document.querySelector('input[placeholder*="App ID" i]');
  const durSel = document.getElementById('duration') || document.getElementById('durationSelect');
  const offerSel = document.getElementById('offerSelect');

  // 1. Jab App ID type karke bahar click kare ya enter dabaye -> streak check hoga
  if (appIdInput) {
    appIdInput.addEventListener('change', () => checkMemberStreakForPortal(appIdInput.value.trim()));
    appIdInput.addEventListener('blur', () => checkMemberStreakForPortal(appIdInput.value.trim()));
  }

  // 2. Jab Duration change kare (1 month / 3 months / 6 months / 1 year) -> lock/unlock update hoga
  if (durSel) {
    durSel.addEventListener('change', () => updateStreakOfferLock());
  }

  // 3. Jab Offer dropdown khole -> latest lock/unlock status dikhega
  if (offerSel) {
    offerSel.addEventListener('focus', () => updateStreakOfferLock());
  }
});



// ---------- 2-WAY AUTO BALANCE DUE <-> FINAL PAID SYNC ----------
const balanceDueInput = document.getElementById('balanceDue');

function getPayableAmount() {
  const pkg = Number(document.getElementById('packageFees')?.value || 0);
  const offDisc = Number(document.getElementById('offerDiscount')?.value || 0);
  const extDisc = Number(document.getElementById('discount')?.value || 0);
  return Math.max(0, pkg - offDisc - extDisc);
}

function updateLiveBalance(source) {
  const payable = getPayableAmount();
  const paidEl = document.getElementById('finalAmount');
  const balEl = document.getElementById('balanceDue');
  const sumEl = document.getElementById('sumBalance');
  if (!paidEl || !balEl) return 0;

  let paid = Number(paidEl.value || 0);
  let balance = Number(balEl.value || 0);

  if (source === 'balance') {
    // Balance dala -> Final Paid auto-update
    balance = Math.max(0, Math.min(balance, payable));
    paid = Math.max(0, payable - balance);
    paidEl.value = paid;
    if (typeof recalculateSplitPayment === 'function') recalculateSplitPayment();
  } else {
    // Fees / Discount / Final Paid badla -> Balance auto-update
    balance = Math.max(0, payable - paid);
    balEl.value = balance;
  }

  if (sumEl) {
    sumEl.textContent = balance > 0 ? `₹${balance.toLocaleString('en-IN')}` : '₹0 (Full Paid)';
    sumEl.style.color = balance > 0 ? '#f87171' : '#4ade80';
  }
  return balance;
}

document.addEventListener('DOMContentLoaded', () => {
  const balEl = document.getElementById('balanceDue');
  if (balEl) {
    balEl.addEventListener('input', () => updateLiveBalance('balance'));
  }

  ['packageFees', 'offerDiscount', 'discount', 'finalAmount', 'offerSelect'].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('input', () => updateLiveBalance('paid'));
      el.addEventListener('change', () => updateLiveBalance('paid'));
    }
  });
});
