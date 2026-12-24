// Paste your single deployed Google Apps Script Web App URL here:
const APPSCRIPT_URL = 'https://script.google.com/macros/s/AKfycbxuWL-es4MslvOaiIINEODa4juqONrtQhiunUw0ar1NnTbjq8Fd4XSSBz-tN9t204w2/exec';

const monthNames = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

// Official Reborn Membership Rate Matrix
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

// Mode switching elements
const entryTypeSelect = document.getElementById('entryType');
const generatorContainer = document.getElementById('generatorContainer');
const formTitle = document.getElementById('formTitle');
const gapStatusWrapper = document.getElementById('gapStatusWrapper');
const gapStatusSelect = document.getElementById('gapStatus');

// Form fields
const unifiedForm = document.getElementById('unifiedForm');
const appIdInput = document.getElementById('appId');
const nameInput = document.getElementById('name');
const packageSelect = document.getElementById('package');
const categorySelect = document.getElementById('category');
const durationSelect = document.getElementById('duration');
const startDateInput = document.getElementById('startDate');
const offerSelect = document.getElementById('offerSelect');
const offerHint = document.getElementById('offerHint');
const packageFeesInput = document.getElementById('packageFees');
const discountInput = document.getElementById('discount');
const finalAmountInput = document.getElementById('finalAmount');
const paymentModeSelect = document.getElementById('paymentMode');
const createdBySelect = document.getElementById('createdBy');
const splitSection = document.getElementById('splitSection');
const cashAmountInput = document.getElementById('cashAmount');
const onlineAmountInput = document.getElementById('onlineAmount');

// Live summary labels
const sumPackageFees = document.getElementById('sumPackageFees');
const sumDiscount = document.getElementById('sumDiscount');
const sumFinalAmount = document.getElementById('sumFinalAmount');
const sumCash = document.getElementById('sumCash');
const sumOnline = document.getElementById('sumOnline');

let isManualFinalAmount = false;
let allActiveOffers = [];

// 0. Load Active Offers from Google Sheet on page load
async function loadActiveOffers() {
  if (!APPSCRIPT_URL || APPSCRIPT_URL.includes('YOUR_DEPLOYED')) return;
  try {
    const res = await fetch(`${APPSCRIPT_URL}?action=getOffers`);
    const json = await res.json();
    if (json.status === 'success' && Array.isArray(json.offers)) {
      allActiveOffers = json.offers;
      populateOffersDropdown(entryTypeSelect.value);
    }
  } catch (err) {
    console.warn('Could not load offers:', err);
  }
}

function populateOffersDropdown(entryType) {
  offerSelect.innerHTML = '<option value="">No Offer</option>';
  offerHint.textContent = '';

  const filtered = allActiveOffers.filter(o => {
    if (!entryType) return true;
    const scope = (o.appliesTo || 'All').toLowerCase();
    return scope === 'all' || scope === entryType.toLowerCase();
  });

  filtered.forEach((o, idx) => {
    const label = o.type.includes('%')
      ? `${o.name} (${o.value}% OFF)`
      : `${o.name} (₹${o.value} OFF)`;
    const opt = document.createElement('option');
    opt.value = o.name;
    opt.textContent = label;
    opt.dataset.type = o.type;
    opt.dataset.value = o.value;
    offerSelect.appendChild(opt);
  });
}

function applySelectedOffer() {
  const selectedOpt = offerSelect.options[offerSelect.selectedIndex];
  const fees = parseFloat(packageFeesInput.value) || 0;

  if (!selectedOpt || !selectedOpt.value) {
    offerHint.textContent = '';
    return;
  }

  const type = selectedOpt.dataset.type || '';
  const val = parseFloat(selectedOpt.dataset.value) || 0;
  let computedDiscount = 0;

  if (type.includes('%')) {
    computedDiscount = Math.round((fees * val) / 100);
    offerHint.textContent = `Applied: ${val}% off ₹${fees} = ₹${computedDiscount} discount`;
  } else {
    computedDiscount = Math.min(val, fees);
    offerHint.textContent = `Applied: Flat ₹${computedDiscount} discount`;
  }

  discountInput.value = computedDiscount;
  isManualFinalAmount = false;
  recalculateFinalAmount();
}

offerSelect.addEventListener('change', applySelectedOffer);

// 1. Switch Dedicated Form Based on Renew vs New
entryTypeSelect.addEventListener('change', () => {
  const mode = entryTypeSelect.value;
  generatorContainer.style.display = 'block';
  unifiedForm.reset();
  splitSection.style.display = 'none';
  isManualFinalAmount = false;
  populateOffersDropdown(mode);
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

// 2. Auto-Lookup Package Fees (and re-apply offer if one is selected)
function autoFillPackageFees() {
  const pkg = packageSelect.value;
  const cat = categorySelect.value;
  const dur = durationSelect.value;

  if (pkg && cat && dur && PRICING_TABLE[pkg] && PRICING_TABLE[pkg][cat]) {
    packageFeesInput.value = PRICING_TABLE[pkg][cat][dur] || 0;
    isManualFinalAmount = false;
    if (offerSelect.value) {
      applySelectedOffer();
    } else {
      recalculateFinalAmount();
    }
  }
}

packageSelect.addEventListener('change', autoFillPackageFees);
categorySelect.addEventListener('change', autoFillPackageFees);
durationSelect.addEventListener('change', autoFillPackageFees);

// 3. Date & Time Formatters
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

  hours = hours % 12;
  hours = hours ? hours : 12;
  return `${day} ${month} ${year} ${String(hours).padStart(2, '0')}:${minutes} ${ampm}`;
}

// 4. Financial Calculations
function recalculateFinalAmount() {
  const fees = parseFloat(packageFeesInput.value) || 0;
  const disc = parseFloat(discountInput.value) || 0;

  if (!isManualFinalAmount) {
    finalAmountInput.value = Math.max(0, fees - disc);
  }
  recalculateSplitPayment();
  updateLiveSummary();
}

packageFeesInput.addEventListener('input', () => {
  isManualFinalAmount = false;
  if (offerSelect.value) {
    applySelectedOffer();
  } else {
    recalculateFinalAmount();
  }
});

discountInput.addEventListener('input', () => {
  // Manual edit clears automatic offer hint so tracking stays accurate
  if (offerSelect.value) {
    offerHint.textContent = 'Custom discount edited manually';
  }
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
  sumDiscount.textContent = `₹${parseFloat(discountInput.value) || 0}`;
  sumFinalAmount.textContent = `₹${parseFloat(finalAmountInput.value) || 0}`;
  sumCash.textContent = `₹${parseFloat(cashAmountInput.value) || 0}`;
  sumOnline.textContent = `₹${parseFloat(onlineAmountInput.value) || 0}`;
}

document.getElementById('resetBtn').addEventListener('click', () => {
  unifiedForm.reset();
  offerHint.textContent = '';
  splitSection.style.display = 'none';
  isManualFinalAmount = false;
  updateLiveSummary();
});

// 5. WhatsApp Message Formatter
function buildSingleEntryMessage(item) {
  const isNew = item.entryType === 'New';
  let text = isNew
    ? `✨ *REBORN FITNESS CLUB - NEW ADMISSION ENTRY* ✨\n`
    : `🔄 *REBORN FITNESS CLUB - RENEW MEMBER ENTRY* 🔄\n`;

  text += `━━━━━━━━━━━━━━━━━━━━━\n`;
  text += `🆔 *App ID:* ${item.appId}\n`;
  text += `👤 *Member Name:* ${item.name.toUpperCase()}\n`;
  text += `📦 *Package:* ${item.package} (${item.category})\n`;
  text += `⏳ *Duration:* ${item.duration}\n`;
  text += `📅 *Start Date:* ${item.startDate}\n`;
  if (!isNew) {
    text += `⏸️ *Gap Tha Ya Nhi:* ${item.gapStatus}\n`;
  }
  text += `🏷️ *Package Fees:* ₹${item.packageFees}\n`;
  if (item.offerApplied && item.offerApplied !== 'None') {
    text += `🎉 *Offer Applied:* ${item.offerApplied}\n`;
  }
  text += `🎁 *Discount:* ₹${item.discount}\n`;
  text += `💳 *Final Paid:* *₹${item.finalAmount}* (${item.paymentMode})\n`;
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

// 6. Submit Handler: Sync to Google Sheet + Open Pre-filled WhatsApp
unifiedForm.addEventListener('submit', function (e) {
  e.preventDefault();

  const entryType = entryTypeSelect.value;
  if (!entryType) {
    alert('Please select Renew or New Member first.');
    return;
  }

  const mode = paymentModeSelect.value;
  const finalAmount = parseFloat(finalAmountInput.value) || 0;
  let cash = 0;
  let online = 0;

  if (mode === 'Cash') {
    cash = finalAmount;
  } else if (mode === 'Online') {
    online = finalAmount;
  } else if (mode === 'Cash + Online') {
    cash = parseFloat(cashAmountInput.value) || 0;
    online = parseFloat(onlineAmountInput.value) || 0;
  }

  const singleEntry = {
    entryType: entryType,
    appId: appIdInput.value.trim(),
    name: nameInput.value.trim(),
    package: packageSelect.value,
    category: categorySelect.value,
    duration: durationSelect.value,
    startDate: formatWordDate(startDateInput.value),
    gapStatus: entryType === 'Renew' ? gapStatusSelect.value : '',
    packageFees: parseFloat(packageFeesInput.value) || 0,
    offerApplied: offerSelect.value || 'None',
    discount: parseFloat(discountInput.value) || 0,
    finalAmount: finalAmount,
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
  const whatsappUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(message)}`;
  window.open(whatsappUrl, '_blank');

  unifiedForm.reset();
  offerHint.textContent = '';
  splitSection.style.display = 'none';
  isManualFinalAmount = false;
  updateLiveSummary();
});

// Load offers automatically on startup
loadActiveOffers();
