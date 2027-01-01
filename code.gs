// ============================================================
// REBORN FITNESS CLUB — MASTER BACKEND (Code.gs)
// ============================================================

var CLUB_NAME = 'REBORN FITNESS CLUB';
var CLUB_TAGLINE = 'Built Different, Train Reborn.';
var CLUB_ADDRESS = 'H.NO.28, SADACHAR SOCIETY, Kanakdurga Co-Op Housing Society Limited, Duttawadi, Nagpur, Wadi, Maharashtra 440023';
var CLUB_PHONE = '8010267189';
var CLUB_EMAIL = 'rebornfitness10@gmail.com';
var WEBSITE_URL = 'https://nikhilrsingh.github.io/gym-website';
var INSTAGRAM_URL = 'https://www.instagram.com/reborn.fittness';
var WHATSAPP_URL = 'https://wa.me/918010267189';
var WHATSAPP_GROUP_URL = 'https://chat.whatsapp.com/BE5BqGvQ6IY2Ki5IFHe5Su?s=cl&p=i&iam=2';
var LOGO_URL = 'https://nikhilrsingh.github.io/reborn-renew-report/assets/logo.png';

// Render ADMS Bridge Config
var RENDER_BRIDGE_URL = 'https://reborn-renew-report.onrender.com/api/sync-access';
var BRIDGE_API_SECRET = 'reborn2026secret';

function doGet(e) {
  var params = (e && e.parameter) ? e.parameter : {};
  var action = params.action || '';
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  try {
    if (action === 'getMember') return getMemberByAppId(ss, params.appId);
    if (action === 'getOffers') return getActiveOffers(ss);
    if (action === 'getStaffMembers') return getStaffMembers(ss, params.pass);
    if (action === 'getOwnerReport') return getOwnerReport(ss, params.pass, params.from, params.to, params.source);
    if (action === 'getLeaderboard') return getLeaderboard(ss);
    if (action === 'getMemberStreak') return getMemberStreak(ss, params.appId);


    return jsonResponse({ status: 'ok', message: 'Reborn Fitness API is live.' });
  } catch (err) {
    return jsonResponse({ status: 'error', error: err.toString() });
  }
}

function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    var ss = SpreadsheetApp.getActiveSpreadsheet();

    if (data.action === 'registerMember') return handleRegisterMember(ss, data);
    if (data.action === 'logAttendance') return handleAttendanceLog(ss, data);
    if (data.entryType === 'New' || data.entryType === 'Renew') return handlePortalEntry(ss, data);

    return jsonResponse({ status: 'error', error: 'Unknown action or entryType' });
  } catch (err) {
    return jsonResponse({ status: 'error', error: err.toString() });
  }
}

// ---------- HELPER: READ SETTINGS TAB LIVE ----------
function getSettingsMap(ss) {
  var settings = {
    'gym name': CLUB_NAME,
    'sender email': CLUB_EMAIL,
    'phone': CLUB_PHONE,
    'instagram': INSTAGRAM_URL,
    'website': WEBSITE_URL,
    'address': CLUB_ADDRESS,
    'upcoming offer note': '',
    'whatsapp group': WHATSAPP_GROUP_URL
  };
  var sheet = ss.getSheetByName('Settings');
  if (!sheet || sheet.getLastRow() < 2) return settings;

  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues();
  for (var i = 0; i < rows.length; i++) {
    var key = String(rows[i][0] || '').trim().toLowerCase();
    var val = String(rows[i][1] || '').trim();
    if (key && val) settings[key] = val;
  }
  return settings;
}

// ---------- 1. SMART 3-TAB LOOKUP BY APP ID ----------
function getMemberByAppId(ss, rawAppId) {
  var targetId = String(rawAppId || '').trim();
  if (!targetId) return jsonResponse({ status: 'not_found' });

  var result = {
    appId: targetId, name: '', phone: '', email: '', gender: '', dob: '',
    joinDate: '', status: '', endDate: '', faceAccess: '', streak: 0,
    package: '', category: '', duration: ''
  };
  var foundAny = false;

  var allSheet = ss.getSheetByName('AllMembers');
  if (allSheet && allSheet.getLastRow() > 1) {
    var rows = allSheet.getRange(2, 1, allSheet.getLastRow() - 1, 11).getValues();
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i][0]).trim() === targetId) {
        foundAny = true;
        result.name = rows[i][1] || result.name;
        result.phone = rows[i][2] || result.phone;
        result.email = rows[i][3] || result.email;
        result.gender = rows[i][4] || result.gender;
        result.dob = rows[i][5] || result.dob;
        result.joinDate = rows[i][6] || result.joinDate;
        result.status = rows[i][7] || result.status;
        result.endDate = rows[i][8] || result.endDate;
        result.faceAccess = rows[i][9] || result.faceAccess;
        result.streak = rows[i][10] || result.streak;
        break;
      }
    }
  }

  // Exact NewMembers / RenewMembers column map:
  // A(0)=Invoice No, B(1)=App ID, C(2)=Member Name, D(3)=Email, E(4)=Package, F(5)=Category, G(6)=Duration
  function fillFromLogTab(tabName) {
    var tab = ss.getSheetByName(tabName);
    if (!tab || tab.getLastRow() < 2) return;
    var data = tab.getRange(2, 1, tab.getLastRow() - 1, 7).getValues();
    for (var j = data.length - 1; j >= 0; j--) {
      if (String(data[j][1]).trim() === targetId) {
        foundAny = true;
        if (!result.name && data[j][2]) result.name = data[j][2];
        if (!result.email && data[j][3]) result.email = data[j][3];
        if (!result.package && data[j][4]) result.package = data[j][4];
        if (!result.category && data[j][5]) result.category = data[j][5];
        if (!result.duration && data[j][6]) result.duration = data[j][6];
        break;
      }
    }
  }

  fillFromLogTab('RenewMembers');
  fillFromLogTab('NewMembers');

  if (!foundAny) return jsonResponse({ status: 'not_found' });
  return jsonResponse({ status: 'success', member: result });
}

// ---------- 2. GET ACTIVE OFFERS ----------
function getActiveOffersList(ss) {
  var sheet = ss.getSheetByName('Offers');
  if (!sheet || sheet.getLastRow() < 2) return [];

  var data = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(function (h) {
    return String(h || '').trim().toLowerCase();
  });

  function colIdx(keys) {
    for (var k = 0; k < keys.length; k++) {
      var idx = headers.indexOf(keys[k]);
      if (idx !== -1) return idx;
    }
    return -1;
  }

  var idxName = colIdx(['offer name', 'name', 'offer']);
  var idxType = colIdx(['type', 'discount type']);
  var idxValue = colIdx(['value', 'discount', 'amount']);
  var idxApplies = colIdx(['applies to', 'appliesto', 'mode', 'entry type']);
  var idxPkg = colIdx(['package']);
  var idxCat = colIdx(['category']);
  var idxDur = colIdx(['duration']);
  var idxStatus = colIdx(['status']);

  var offers = [];
  for (var i = 0; i < data.length; i++) {
    var row = data[i];
    var status = idxStatus !== -1 ? String(row[idxStatus] || '').trim().toLowerCase() : 'active';
    var name = idxName !== -1 ? String(row[idxName] || '').trim() : String(row[0] || '').trim();
    if (!name || status !== 'active') continue;
    offers.push({
      name: name,
      type: idxType !== -1 ? String(row[idxType] || '').trim() : String(row[1] || '%').trim(),
      value: parseFloat(idxValue !== -1 ? row[idxValue] : row[2]) || 0,
      appliesTo: idxApplies !== -1 ? String(row[idxApplies] || 'All').trim() : 'All',
      package: idxPkg !== -1 ? String(row[idxPkg] || 'All').trim() : 'All',
      category: idxCat !== -1 ? String(row[idxCat] || 'All').trim() : 'All',
      duration: idxDur !== -1 ? String(row[idxDur] || 'All').trim() : 'All'
    });
  }
  return offers;
}

function getActiveOffers(ss) {
  return jsonResponse({ status: 'success', offers: getActiveOffersList(ss) });
}

// ---------- 3. SELF-REGISTRATION (register.html) ----------
function handleRegisterMember(ss, data) {
  var sheet = ss.getSheetByName('AllMembers');
  if (!sheet) return jsonResponse({ status: 'error', error: 'AllMembers tab missing' });

  var inputPhone = String(data.phone || '').replace(/\D/g, '');
  var lastRow = sheet.getLastRow();
  var maxId = 473;

  if (lastRow > 1) {
    var rows = sheet.getRange(2, 1, lastRow - 1, 3).getValues();
    for (var i = 0; i < rows.length; i++) {
      var existingId = parseInt(rows[i][0], 10);
      if (!isNaN(existingId) && existingId > maxId) maxId = existingId;
      var existingPhone = String(rows[i][2] || '').replace(/\D/g, '');
      if (inputPhone && existingPhone && inputPhone === existingPhone) {
        return jsonResponse({ status: 'success', appId: rows[i][0], duplicate: true });
      }
    }
  }

  var nextId = maxId + 1;
  var today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd/MM/yyyy');

  // Insert at TOP (Row 2) — does NOT touch column widths or row heights
  sheet.insertRowBefore(2);
  sheet.getRange(2, 1, 1, 11).setValues([[
    nextId, data.name || '', data.phone || '', data.email || '',
    data.gender || '', data.dob || '', today, 'Pending', '', '❌', 0
  ]]);

  return jsonResponse({ status: 'success', appId: nextId, duplicate: false });
}

// ---------- 4. GENERATE SEQUENTIAL INVOICE NUMBER ----------
function generateInvoiceNo(sheet) {
  var year = new Date().getFullYear();
  var maxSeq = 0;
  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    var invCols = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < invCols.length; i++) {
      var val = String(invCols[i][0] || '').trim();
      var m = val.match(/RFC-\d{4}-(\d+)/i);
      if (m) {
        var num = parseInt(m[1], 10);
        if (num > maxSeq) maxSeq = num;
      }
    }
  }
  return 'RFC-' + year + '-' + String(maxSeq + 1).padStart(3, '0');
}

// ---------- 5. PORTAL ENTRY (EXACT 18-COLUMN MATCH) ----------
function handlePortalEntry(ss, data) {
  var targetTabName = (data.entryType === 'New') ? 'NewMembers' : 'RenewMembers';
  var logSheet = ss.getSheetByName(targetTabName);
  if (!logSheet) return jsonResponse({ status: 'error', error: targetTabName + ' tab missing' });

  var invoiceNo = generateInvoiceNo(logSheet);
  var offerDiscount = parseFloat(data.offerDiscount) || 0;
  var manualDiscount = parseFloat(data.manualDiscount) || 0;
  var totalDiscount = offerDiscount + manualDiscount;

  var offerLabel = data.offerApplied && data.offerApplied !== 'None' ? data.offerApplied : 'None';
  if (offerDiscount > 0 && manualDiscount > 0) {
    offerLabel = offerLabel + ' (-₹' + offerDiscount + ') + Extra (-₹' + manualDiscount + ')';
  } else if (manualDiscount > 0 && offerLabel === 'None') {
    offerLabel = 'Extra Discount';
  }

    // NewMembers mein 18 columns (bina Gap column ke), RenewMembers mein 19 columns (Gap ke saath)
  var rowData = [
    invoiceNo,
    data.appId || '',
    data.name || '',
    data.email || '',
    data.package || '',
    data.category || '',
    data.duration || '',
    data.startDate || ''
  ];

  if (data.entryType === 'Renew') {
    rowData.push(data.gapStatus || '');
  }

    var balanceDue = parseFloat(data.balanceDue) || 0;

  rowData = rowData.concat([
    parseFloat(data.packageFees) || 0,
    offerLabel,
    totalDiscount,
    parseFloat(data.finalAmount) || 0,
    data.paymentMode || '',
    parseFloat(data.cashAmount) || 0,
    parseFloat(data.onlineAmount) || 0,
    data.timestamp || '',
    data.createdBy || '',
    '✅',
    balanceDue
  ]);


  logSheet.appendRow(rowData);


  syncMemberToAllMembers(ss, data);

  if (data.email) {
    sendPremiumInvoiceEmail(ss, data, invoiceNo, offerDiscount, manualDiscount);
  }

  return jsonResponse({ status: 'success', invoiceNo: invoiceNo, savedTo: targetTabName });
}

function syncMemberToAllMembers(ss, data) {
  var sheet = ss.getSheetByName('AllMembers');
  if (!sheet) return;
  var appId = String(data.appId || '').trim();
  if (!appId) return;

  var endDateStr = calculateEndDate(data.startDate, data.duration);
  var todayStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd/MM/yyyy');

  var lastRow = sheet.getLastRow();
  var foundRow = -1;
  if (lastRow > 1) {
    var ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < ids.length; i++) {
      if (String(ids[i][0]).trim() === appId) {
        foundRow = i + 2;
        break;
      }
    }
  }

    if (foundRow !== -1) {
    if (data.name) sheet.getRange(foundRow, 2).setValue(data.name);
    if (data.email) sheet.getRange(foundRow, 4).setValue(data.email);
    sheet.getRange(foundRow, 8).setValue('Active');
    sheet.getRange(foundRow, 9).setValue(endDateStr);
    sheet.getRange(foundRow, 10).setValue('✅');
    sheet.getRange(foundRow, 11).setValue(parseFloat(data.balanceDue) || 0);
  } else {
    sheet.insertRowBefore(2);
    sheet.getRange(2, 1, 1, 11).setValues([[
      appId, data.name || '', '', data.email || '', '', '',
      todayStr, 'Active', endDateStr, '✅', parseFloat(data.balanceDue) || 0
    ]]);
  }


    // Portal se save hone par bhi machine par auto-allow bhejo
  try {
    UrlFetchApp.fetch(RENDER_BRIDGE_URL, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify({
        secret: BRIDGE_API_SECRET,
        appId: appId,
        name: data.name || '',
        active: true
      }),
      muteHttpExceptions: true
    });
  } catch (err) {
    Logger.log('Portal sync error: ' + err.toString());
  }

}

function calculateEndDate(startDateStr, durationStr) {
  var dt = new Date(startDateStr);
  if (isNaN(dt.getTime())) dt = new Date();
  var d = String(durationStr || '').toLowerCase();
  if (d.indexOf('1 month') !== -1) dt.setMonth(dt.getMonth() + 1);
  else if (d.indexOf('3 month') !== -1) dt.setMonth(dt.getMonth() + 3);
  else if (d.indexOf('6 month') !== -1) dt.setMonth(dt.getMonth() + 6);
  else if (d.indexOf('1 year') !== -1) dt.setFullYear(dt.getFullYear() + 1);
  return Utilities.formatDate(dt, Session.getScriptTimeZone(), 'dd/MM/yyyy');
}

// ---------- 6. UPGRADED PREMIUM EMAIL + PDF INVOICE ----------
function sendPremiumInvoiceEmail(ss, data, invoiceNo, offerDiscount, manualDiscount) {
  try {
    var cfg = getSettingsMap(ss);
    var liveClubName = cfg['gym name'] || CLUB_NAME;
    var livePhone = cfg['phone'] || CLUB_PHONE;
    var liveEmail = cfg['sender email'] || CLUB_EMAIL;
    var liveAddress = cfg['address'] || CLUB_ADDRESS;
    var liveWebsite = cfg['website'] || WEBSITE_URL;
    var liveInsta = cfg['instagram'] || INSTAGRAM_URL;
    var liveWaGroup = cfg['whatsapp group'] || WHATSAPP_GROUP_URL;
    var liveWaChat = 'https://wa.me/91' + String(livePhone).replace(/\D/g, '').slice(-10);
    var liveOfferNote = cfg['upcoming offer note'] || '';

    var isNew = data.entryType === 'New';
    var entryLabel = isNew ? 'NEW MEMBERSHIP' : 'MEMBERSHIP RENEWAL';
    var endDateStr = calculateEndDate(data.startDate, data.duration);
    var subject = isNew
      ? 'Invoice ' + invoiceNo + ' — Welcome to ' + liveClubName + ' (App ID: ' + data.appId + ')'
      : 'Invoice ' + invoiceNo + ' — Membership Renewed at ' + liveClubName + ' (App ID: ' + data.appId + ')';

    // Deduplicate active offers so each offer name appears ONLY ONCE
    var activeOffers = getActiveOffersList(ss);
    var seenNames = {};
    var offersListHtml = '';
    for (var i = 0; i < activeOffers.length; i++) {
      var oKey = String(activeOffers[i].name || '').trim().toLowerCase();
      if (!oKey || seenNames[oKey]) continue;
      seenNames[oKey] = true;
      offersListHtml += '<li style="margin:4px 0;"><strong>' + activeOffers[i].name + '</strong> — Ask at the front desk!</li>';
    }

    // Separate Offer Discount & Extra Discount rows
    var discountRowsHtml = '';
    var pdfDiscountRowsHtml = '';
        var balanceDue = parseFloat(data.balanceDue) || 0;
    var emailBalanceRowHtml = balanceDue > 0
      ? '<tr><td style="padding:8px 0;color:#dc2626;font-weight:700;font-size:14px;">Balance Due</td><td style="padding:8px 0;text-align:right;color:#dc2626;font-weight:800;font-size:15px;">₹' + balanceDue + '</td></tr>'
      : '';
    var pdfBalanceRowHtml = balanceDue > 0
      ? '<tr style="background:#fef2f2;"><td style="padding:10px 14px;color:#dc2626;font-weight:bold;border-bottom:1px solid #fecaca;">Balance Due</td><td style="padding:10px 14px;text-align:right;color:#dc2626;font-weight:bold;border-bottom:1px solid #fecaca;">₹' + balanceDue + '</td></tr>'
      : '';

    if (offerDiscount > 0) {
      var oName = (data.offerApplied && data.offerApplied !== 'None') ? data.offerApplied : 'Offer';
      discountRowsHtml += '<tr><td style="padding:8px 0;color:#16a34a;font-size:14px;">Offer Discount (' + oName + ')</td><td style="padding:8px 0;text-align:right;color:#16a34a;font-weight:700;font-size:14px;">- ₹' + offerDiscount + '</td></tr>';
      pdfDiscountRowsHtml += '<tr><td style="padding:10px 14px;color:#16a34a;border-bottom:1px solid #f1f5f9;">Offer Discount (' + oName + ')</td><td style="padding:10px 14px;text-align:right;color:#16a34a;font-weight:bold;border-bottom:1px solid #f1f5f9;">- ₹' + offerDiscount + '</td></tr>';
    }
    if (manualDiscount > 0) {
      discountRowsHtml += '<tr><td style="padding:8px 0;color:#e11d48;font-size:14px;">Extra Discount</td><td style="padding:8px 0;text-align:right;color:#e11d48;font-weight:700;font-size:14px;">- ₹' + manualDiscount + '</td></tr>';
      pdfDiscountRowsHtml += '<tr><td style="padding:10px 14px;color:#e11d48;border-bottom:1px solid #f1f5f9;">Extra Discount</td><td style="padding:10px 14px;text-align:right;color:#e11d48;font-weight:bold;border-bottom:1px solid #f1f5f9;">- ₹' + manualDiscount + '</td></tr>';
    }

    var offersBoxHtml = '';
    if (liveOfferNote || offersListHtml) {
      offersBoxHtml =
        '<div style="background:#fffbeb;border:1px solid #fde68a;border-left:4px solid #d97706;border-radius:12px;padding:15px 16px;margin-bottom:20px;font-size:13px;color:#78350f;">' +
          '<div style="font-weight:800;font-size:14px;margin-bottom:6px;color:#92400e;">🎉 Ongoing & Upcoming Offers</div>' +
          (liveOfferNote ? '<p style="margin:0 0 6px;line-height:1.45;">' + liveOfferNote + '</p>' : '') +
          (offersListHtml ? '<ul style="margin:4px 0 0;padding-left:18px;">' + offersListHtml + '</ul>' : '') +
        '</div>';
    }

    // Premium HTML Email
    var emailHtml =
      '<div style="background:#0f0f12;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;">' +
        '<div style="max-width:560px;margin:auto;background:#ffffff;border-radius:18px;overflow:hidden;box-shadow:0 12px 32px rgba(0,0,0,0.28);">' +
          '<div style="background:linear-gradient(135deg,#dc2626 0%,#7f1d1d 100%);padding:30px 22px;text-align:center;">' +
            '<img src="' + LOGO_URL + '" alt="' + liveClubName + '" style="height:68px;width:68px;border-radius:14px;object-fit:cover;margin-bottom:12px;border:2px solid rgba(255,255,255,0.35);background:#000;">' +
            '<h1 style="margin:0;color:#ffffff;font-size:22px;letter-spacing:1.8px;font-weight:800;">' + String(liveClubName).toUpperCase() + '</h1>' +
            '<div style="display:inline-block;margin-top:8px;padding:5px 12px;border-radius:999px;background:rgba(0,0,0,0.28);color:#fecaca;font-size:11px;font-weight:700;letter-spacing:1px;">' + entryLabel + ' • ' + invoiceNo + '</div>' +
          '</div>' +
          '<div style="padding:26px 24px;color:#18181b;">' +
            '<p style="margin:0 0 8px;font-size:16px;font-weight:700;">Hi ' + String(data.name || '').toUpperCase() + ' 👋</p>' +
            '<p style="margin:0 0 20px;font-size:14px;color:#52525b;line-height:1.55;">' +
              (isNew ? 'Welcome to the Reborn family! Your membership is officially active.' : 'Thank you for renewing with us! Your membership has been extended.') +
              ' Your printable PDF invoice (<strong>' + invoiceNo + '.pdf</strong>) is attached below.' +
            '</p>' +
            '<div style="background:#f8fafc;border:1px solid #e2e8f0;border-left:4px solid #dc2626;border-radius:12px;padding:18px;margin-bottom:18px;">' +
              '<table style="width:100%;border-collapse:collapse;">' +
                '<tr><td style="padding:7px 0;color:#64748b;font-size:14px;">App ID</td><td style="padding:7px 0;text-align:right;font-weight:800;font-size:14px;color:#0f172a;">#' + data.appId + '</td></tr>' +
                '<tr><td style="padding:7px 0;color:#64748b;font-size:14px;">Package</td><td style="padding:7px 0;text-align:right;font-weight:700;font-size:14px;color:#0f172a;">' + data.package + ' (' + data.category + ') • ' + data.duration + '</td></tr>' +
                '<tr><td style="padding:7px 0;color:#64748b;font-size:14px;">Start Date</td><td style="padding:7px 0;text-align:right;font-size:14px;color:#0f172a;">' + data.startDate + '</td></tr>' +
                '<tr><td style="padding:7px 0;color:#64748b;font-size:14px;">Valid Till</td><td style="padding:7px 0;text-align:right;font-weight:700;font-size:14px;color:#0f172a;">' + endDateStr + '</td></tr>' +
                '<tr><td colspan="2"><hr style="border:0;border-top:1px dashed #cbd5e1;margin:8px 0;"></td></tr>' +
                '<tr><td style="padding:6px 0;color:#64748b;font-size:14px;">Package Fees</td><td style="padding:6px 0;text-align:right;font-size:14px;color:#0f172a;">₹' + data.packageFees + '</td></tr>' +
                discountRowsHtml +
                '<tr><td colspan="2"><hr style="border:0;border-top:1px solid #cbd5e1;margin:8px 0;"></td></tr>' +
                '<tr><td style="padding:4px 0;font-weight:800;font-size:16px;color:#0f172a;">FINAL PAID</td><td style="padding:4px 0;text-align:right;"><span style="color:#16a34a;font-weight:800;font-size:20px;">₹' + data.finalAmount + '</span><br><span style="color:#64748b;font-size:12px;">' + data.paymentMode + '</span></td></tr>' +
emailBalanceRowHtml +
              '</table>' +
            '</div>' +
            '<div style="background:#f1f5f9;border-radius:10px;padding:12px 16px;text-align:center;font-style:italic;color:#334155;font-size:13px;margin-bottom:18px;">' +
              '"🔥 Stronger than yesterday. Built different, trained Reborn."' +
            '</div>' +
            offersBoxHtml +
            '<table style="width:100%;border-spacing:6px 0;margin-bottom:8px;"><tr>' +
              '<td style="width:50%;text-align:center;background:#dc2626;border-radius:10px;padding:11px 6px;"><a href="' + liveWebsite + '" style="color:#ffffff;text-decoration:none;font-weight:700;font-size:12px;">🌐 Visit Website</a></td>' +
              '<td style="width:50%;text-align:center;background:#db2777;border-radius:10px;padding:11px 6px;"><a href="' + liveInsta + '" style="color:#ffffff;text-decoration:none;font-weight:700;font-size:12px;">📸 Instagram</a></td>' +
            '</tr></table>' +
            '<table style="width:100%;border-spacing:6px 0;margin-bottom:20px;"><tr>' +
              '<td style="width:50%;text-align:center;background:#16a34a;border-radius:10px;padding:11px 6px;"><a href="' + liveWaChat + '" style="color:#ffffff;text-decoration:none;font-weight:700;font-size:12px;">💬 Chat with Owner</a></td>' +
              '<td style="width:50%;text-align:center;background:#0f766e;border-radius:10px;padding:11px 6px;"><a href="' + liveWaGroup + '" style="color:#ffffff;text-decoration:none;font-weight:700;font-size:12px;">👥 Join WhatsApp Group</a></td>' +
            '</tr></table>' +
            '<div style="border-top:1px solid #e2e8f0;padding-top:14px;text-align:center;font-size:11px;color:#64748b;line-height:1.55;">' +
              liveAddress + '<br>Phone: <strong>' + livePhone + '</strong> • Processed by <strong>' + (data.createdBy || 'Staff') + '</strong>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    // Upgraded Printable PDF Invoice
    var pdfHtml =
      '<!DOCTYPE html><html><body style="font-family:Arial,Helvetica,sans-serif;padding:24px;color:#0f172a;background:#fff;">' +
        '<div style="max-width:680px;margin:auto;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">' +
          '<div style="background:linear-gradient(135deg,#dc2626,#7f1d1d);color:#fff;padding:22px 24px;">' +
            '<table style="width:100%;border-collapse:collapse;"><tr>' +
              '<td style="width:68px;vertical-align:middle;"><img src="' + LOGO_URL + '" style="width:58px;height:58px;border-radius:12px;border:2px solid rgba(255,255,255,0.3);background:#000;"></td>' +
              '<td style="vertical-align:middle;">' +
                '<div style="font-size:21px;font-weight:800;letter-spacing:1px;">' + String(liveClubName).toUpperCase() + '</div>' +
                '<div style="font-size:11px;color:#fecaca;margin-top:3px;">' + CLUB_TAGLINE + '</div>' +
              '</td>' +
              '<td style="text-align:right;vertical-align:middle;">' +
                '<div style="display:inline-block;background:rgba(255,255,255,0.18);padding:4px 10px;border-radius:999px;font-size:10px;font-weight:bold;letter-spacing:0.8px;">PAID RECEIPT</div>' +
                '<div style="font-size:14px;font-weight:bold;margin-top:6px;">' + invoiceNo + '</div>' +
                '<div style="font-size:10px;color:#fee2e2;margin-top:2px;">' + (data.timestamp || '') + '</div>' +
              '</td>' +
            '</tr></table>' +
          '</div>' +
          '<div style="padding:24px;">' +
            '<table style="width:100%;margin-bottom:20px;font-size:12px;border-collapse:collapse;"><tr>' +
              '<td style="width:55%;vertical-align:top;padding:12px;background:#f8fafc;border-radius:10px;">' +
                '<div style="font-size:10px;color:#64748b;font-weight:bold;letter-spacing:0.6px;">BILLED TO</div>' +
                '<div style="font-size:15px;font-weight:bold;color:#0f172a;margin:4px 0;">' + String(data.name || '').toUpperCase() + '</div>' +
                '<div style="color:#475569;">App ID: <strong>#' + data.appId + '</strong></div>' +
                '<div style="color:#475569;">' + (data.email || '') + '</div>' +
              '</td>' +
              '<td style="width:4%;"></td>' +
              '<td style="width:41%;vertical-align:top;padding:12px;background:#f8fafc;border-radius:10px;text-align:right;">' +
                '<div style="font-size:10px;color:#64748b;font-weight:bold;letter-spacing:0.6px;">MEMBERSHIP</div>' +
                '<div style="font-size:13px;font-weight:bold;color:#dc2626;margin:4px 0;">' + entryLabel + '</div>' +
                '<div style="color:#475569;">Valid Till: <strong>' + endDateStr + '</strong></div>' +
                '<div style="color:#475569;">By: ' + (data.createdBy || 'Staff') + '</div>' +
              '</td>' +
            '</tr></table>' +
            '<table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:20px;border:1px solid #e2e8f0;">' +
              '<tr style="background:#0f172a;color:#fff;">' +
                '<th style="text-align:left;padding:10px 14px;font-size:12px;">Description</th>' +
                '<th style="text-align:right;padding:10px 14px;font-size:12px;">Details / Amount</th>' +
              '</tr>' +
              '<tr><td style="padding:10px 14px;border-bottom:1px solid #f1f5f9;">Package</td><td style="padding:10px 14px;text-align:right;font-weight:bold;border-bottom:1px solid #f1f5f9;">' + data.package + ' (' + data.category + ')</td></tr>' +
              '<tr><td style="padding:10px 14px;border-bottom:1px solid #f1f5f9;">Duration</td><td style="padding:10px 14px;text-align:right;border-bottom:1px solid #f1f5f9;">' + data.duration + '</td></tr>' +
              '<tr><td style="padding:10px 14px;border-bottom:1px solid #f1f5f9;">Start Date</td><td style="padding:10px 14px;text-align:right;border-bottom:1px solid #f1f5f9;">' + data.startDate + '</td></tr>' +
              '<tr><td style="padding:10px 14px;border-bottom:1px solid #f1f5f9;">Package Fees</td><td style="padding:10px 14px;text-align:right;border-bottom:1px solid #f1f5f9;">₹' + data.packageFees + '</td></tr>' +
              pdfDiscountRowsHtml +
              '<tr><td style="padding:10px 14px;border-bottom:1px solid #f1f5f9;">Payment Mode</td><td style="padding:10px 14px;text-align:right;border-bottom:1px solid #f1f5f9;">' + data.paymentMode + '</td></tr>' +
              '<tr style="background:#f0fdf4;"><td style="padding:12px 14px;font-weight:bold;font-size:15px;color:#0f172a;">FINAL PAID</td><td style="padding:12px 14px;text-align:right;font-weight:bold;font-size:17px;color:#16a34a;">₹' + data.finalAmount + '</td></tr>' +
pdfBalanceRowHtml +
            '</table>' +
            '<div style="border-left:4px solid #dc2626;background:#f8fafc;padding:10px 14px;font-size:12px;color:#334155;border-radius:0 8px 8px 0;margin-bottom:18px;">' +
              '🔥 <strong>Motivation:</strong> "Stronger than yesterday. Built different, trained Reborn."' +
            '</div>' +
            '<div style="text-align:center;font-size:10px;color:#64748b;border-top:1px solid #e2e8f0;padding-top:12px;line-height:1.5;">' +
              liveAddress + '<br>' +
              'Phone: ' + livePhone + ' | Email: ' + liveEmail + ' | Website: ' + liveWebsite + '<br>' +
              'Instagram: ' + liveInsta + '<br>' +
              'This is a system-generated invoice from ' + liveClubName + '.' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</body></html>';

    var pdfBlob = Utilities.newBlob(pdfHtml, 'text/html', invoiceNo + '.html')
      .getAs('application/pdf')
      .setName(invoiceNo + '.pdf');

    MailApp.sendEmail({
      to: data.email,
      subject: subject,
      htmlBody: emailHtml,
      attachments: [pdfBlob],
      name: liveClubName
    });
  } catch (e) {
    Logger.log('Email error: ' + e.toString());
  }
}

// ---------- 7. ATTENDANCE LOG (1 ENTRY PER DAY PER MEMBER) ----------
function handleAttendanceLog(ss, data) {
  var sheet = ss.getSheetByName('Attendance');
  if (!sheet) return jsonResponse({ status: 'error', error: 'Attendance tab missing' });

  var appId = String(data.appId || '').trim();
  var rawTs = String(data.timestamp || '').trim(); // "2026-12-27 22:58:17"
  var parts = rawTs.split(' ');
  var dateStr = parts[0] || Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  var timeStr = parts[1] || Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'HH:mm:ss');

  // Same Date + Same App ID aaj already save hai toh SKIP karega
  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    var startRow = Math.max(2, lastRow - 300);
    var recent = sheet.getRange(startRow, 1, lastRow - startRow + 1, 2).getValues();
    for (var i = recent.length - 1; i >= 0; i--) {
      var rowDate = recent[i][0] instanceof Date
        ? Utilities.formatDate(recent[i][0], Session.getScriptTimeZone(), 'yyyy-MM-dd')
        : String(recent[i][0]).trim();
      var rowAppId = String(recent[i][1]).trim();

      if (rowDate === dateStr && rowAppId === appId) {
        return jsonResponse({ status: 'already_marked_today' });
      }
    }
  }

  // AllMembers tab se Member Name lookup
  var memberName = '';
  var allSheet = ss.getSheetByName('AllMembers');
  if (allSheet && allSheet.getLastRow() > 1 && appId) {
    var rows = allSheet.getRange(2, 1, allSheet.getLastRow() - 1, 2).getValues();
    for (var j = 0; j < rows.length; j++) {
      if (String(rows[j][0]).trim() === appId) {
        memberName = rows[j][1] || '';
        break;
      }
    }
  }

  // Exact order: Date | App ID | Member Name | Time | Status | Source
  sheet.appendRow([
    dateStr,
    appId,
    memberName,
    timeStr,
    data.status || 'IN',
    data.source || 'eSSL-ADMS'
  ]);

  return jsonResponse({ status: 'success' });
}


// ---------- 8. AUTO BLOCK / ALLOW ON MACHINE (AllMembers Edit Trigger) ----------
function onMemberStatusEdit(e) {
  if (!e || !e.range) return;
  var sheet = e.range.getSheet();
  if (sheet.getName() !== 'AllMembers') return;

  var col = e.range.getColumn();
  var row = e.range.getRow();
  if (row < 2) return;

  // Column H (8) = Status, Column J (10) = Face Access
  if (col !== 8 && col !== 10) return;

  var rowVals = sheet.getRange(row, 1, 1, 10).getValues()[0];
  var appId = String(rowVals[0] || '').trim();
  var name = String(rowVals[1] || '').trim();
  var status = String(rowVals[7] || '').trim().toLowerCase();
  var faceAccess = String(rowVals[9] || '').trim();

  if (!appId) return;

  // Active aur ❌ nahi hone par hi allow, warna BLOCK
  var shouldAllow = (status === 'active' && faceAccess !== '❌');

  try {
    UrlFetchApp.fetch(RENDER_BRIDGE_URL, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify({
        secret: BRIDGE_API_SECRET,
        appId: appId,
        name: name,
        active: shouldAllow
      }),
      muteHttpExceptions: true
    });
  } catch (err) {
    Logger.log('Bridge sync error: ' + err.toString());
  }
}

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}


// ---------- PASSWORDS ----------
var STAFF_PASSWORD = 'Staff@login';
var ADMIN_PASSWORD = 'Reborn@Ankit';

// ---------- A. STAFF LOOKUP (NO TOTALS / NO COLLECTIONS) ----------
function getStaffMembers(ss, pass) {
  if (String(pass || '') !== STAFF_PASSWORD && String(pass || '') !== ADMIN_PASSWORD) {
    return jsonResponse({ status: 'unauthorized', error: 'Invalid Staff Password' });
  }
  var sheet = ss.getSheetByName('AllMembers');
  if (!sheet || sheet.getLastRow() < 2) return jsonResponse({ status: 'success', members: [] });

  var tz = Session.getScriptTimeZone();
  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 11).getValues();
  var members = rows.map(function (r) {
    return {
      appId: String(r[0] || '').trim(),
      name: String(r[1] || '').trim(),
      phone: String(r[2] || '').trim(),
      email: String(r[3] || '').trim(),
      status: String(r[7] || '').trim(),
      endDate: r[8] instanceof Date ? Utilities.formatDate(r[8], tz, 'dd/MM/yyyy') : String(r[8] || '').trim(),
      faceAccess: String(r[9] || '').trim(),
      balance: parseFloat(r[10]) || 0
    };
  }).filter(function (m) { return m.appId !== ''; });

  return jsonResponse({ status: 'success', members: members });
}

// ---------- B. OWNER FINANCE & DISCOUNT REPORT (ADMIN ONLY) ----------
function parseAnyDate_(val) {
  if (!val) return null;
  if (val instanceof Date && !isNaN(val.getTime())) return val;
  var s = String(val).trim();
  // dd/mm/yyyy
  var m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return new Date(parseInt(m[3], 10), parseInt(m[2], 10) - 1, parseInt(m[1], 10));
  // yyyy-mm-dd
  var m2 = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m2) return new Date(parseInt(m2[1], 10), parseInt(m2[2], 10) - 1, parseInt(m2[3], 10));
  var d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

function getOwnerReport(ss, pass, fromStr, toStr, sourceFilter) {
  if (String(pass || '') !== ADMIN_PASSWORD) {
    return jsonResponse({ status: 'unauthorized', error: 'Invalid Admin Password' });
  }
  var fromDt = fromStr ? new Date(fromStr + 'T00:00:00') : null;
  var toDt = toStr ? new Date(toStr + 'T23:59:59') : null;
  var src = String(sourceFilter || 'all').toLowerCase(); // 'all' | 'current' | 'old'

  var summary = {
    totalCollection: 0, cash: 0, online: 0,
    newTotal: 0, renewTotal: 0, oldTotal: 0,
    totalDiscount: 0, recordCount: 0,
    pendingBalance: 0, pendingCount: 0,
    byOffer: {},
    recent: []
  };

  function inRange(dt) {
    if (!dt) return true;
    if (fromDt && dt < fromDt) return false;
    if (toDt && dt > toDt) return false;
    return true;
  }

   // 1. Current NewMembers & RenewMembers
  if (src === 'all' || src === 'current') {
    ['NewMembers', 'RenewMembers'].forEach(function (tabName) {
      var sh = ss.getSheetByName(tabName);
      if (!sh || sh.getLastRow() < 2) return;
      var isRenew = (tabName === 'RenewMembers');
      var vals = sh.getRange(2, 1, sh.getLastRow() - 1, isRenew ? 19 : 18).getValues();
      var offIdx = isRenew ? 10 : 9;
      var discIdx = isRenew ? 11 : 10;
      var paidIdx = isRenew ? 12 : 11;
      var modeIdx = isRenew ? 13 : 12;
      var cashIdx = isRenew ? 14 : 13;
      var onlIdx = isRenew ? 15 : 14;
      var tsIdx = isRenew ? 16 : 15;

      // YEH LINE ADD KI HAI (27 Dec 2026 cutoff):
      var cutoffDt = (src === 'all') ? new Date(2026, 11, 27, 0, 0, 0) : null;

      vals.forEach(function (r) {
        var dt = parseAnyDate_(r[tsIdx] || r[7]);
        // YEH LINE ADD KI HAI:
        if (cutoffDt && dt && dt < cutoffDt) return;
        if (!inRange(dt)) return;

        var paid = parseFloat(r[paidIdx]) || 0;
        var cash = parseFloat(r[cashIdx]) || 0;
        var onl = parseFloat(r[onlIdx]) || 0;
        var disc = parseFloat(r[discIdx]) || 0;
        var offer = String(r[offIdx] || 'None / Manual').trim() || 'None / Manual';

        summary.totalCollection += paid;
        summary.cash += cash;
        summary.online += onl;
        summary.totalDiscount += disc;
        summary.recordCount++;
        if (isRenew) summary.renewTotal += paid;
        else summary.newTotal += paid;

        if (!summary.byOffer[offer]) summary.byOffer[offer] = { count: 0, discount: 0, paid: 0 };
        summary.byOffer[offer].count++;
        summary.byOffer[offer].discount += disc;
        summary.byOffer[offer].paid += paid;

        summary.recent.push({
          date: dt ? Utilities.formatDate(dt, Session.getScriptTimeZone(), 'dd/MM/yyyy') : '',
          source: isRenew ? 'Renew' : 'New',
          name: String(r[2] || ''),
          offer: offer,
          discount: disc,
          paid: paid,
          mode: String(r[modeIdx] || '')
        });
      });
    });
  }

  // 2. Old App Data (OldRecords tab)
  if (src === 'all' || src === 'old') {
    var oldSh = ss.getSheetByName('OldRecords');
    if (oldSh && oldSh.getLastRow() > 1) {
      var oldVals = oldSh.getRange(2, 1, oldSh.getLastRow() - 1, 9).getValues();
      oldVals.forEach(function (r) {
        var dt = parseAnyDate_(r[1]);
        if (!inRange(dt)) return;
        var paid = parseFloat(r[6]) || 0;
        var mode = String(r[7] || '').trim().toLowerCase();
        var isCash = (mode === 'cash');

        summary.totalCollection += paid;
        summary.oldTotal += paid;
        if (isCash) summary.cash += paid;
        else summary.online += paid;
        summary.recordCount++;

        summary.recent.push({
          date: dt ? Utilities.formatDate(dt, Session.getScriptTimeZone(), 'dd/MM/yyyy') : '',
          source: 'Old-' + String(r[8] || ''),
          name: String(r[2] || ''),
          offer: 'Old App',
          discount: 0,
          paid: paid,
          mode: String(r[7] || '')
        });
      });
    }
  }

  // 3. Pending Balance from AllMembers
  var allSh = ss.getSheetByName('AllMembers');
  if (allSh && allSh.getLastRow() > 1) {
    var bVals = allSh.getRange(2, 11, allSh.getLastRow() - 1, 1).getValues();
    bVals.forEach(function (r) {
      var b = parseFloat(r[0]) || 0;
      if (b > 0) {
        summary.pendingBalance += b;
        summary.pendingCount++;
      }
    });
  }

  summary.recent = summary.recent.slice(-100).reverse();
  return jsonResponse({ status: 'success', summary: summary });
}

// ---------- C. CONTINUOUS STREAK LEADERBOARD (Starts 1 Jan 2027) ----------
var EXCLUDED_STREAK_IDS = ['1', '49', '87', '268', '338']; // Ankit, Gopi, Suhani, Shravan, Nikhil
var STREAK_START_DATE = '2027-01-01'; // 1 Jan 2027 se count hoga

function getLeaderboard(ss) {
  var tz = Session.getScriptTimeZone();
  var todayStr = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');

  // 1. Holidays tab se chhutti wali dates load karo
  var holidayMap = {};
  var holSh = ss.getSheetByName('Holidays');
  if (holSh && holSh.getLastRow() > 1) {
    holSh.getRange(2, 1, holSh.getLastRow() - 1, 1).getValues().forEach(function (r) {
      if (!r[0]) return;
      var hd = r[0] instanceof Date ? Utilities.formatDate(r[0], tz, 'yyyy-MM-dd') : String(r[0]).trim();
      holidayMap[hd] = true;
    });
  }

  // 2. RenewMembers se last "Streak" offer claim date per App ID nikalo
  var lastClaimByUser = {};
  var renSh = ss.getSheetByName('RenewMembers');
  if (renSh && renSh.getLastRow() > 1) {
    var rVals = renSh.getRange(2, 1, renSh.getLastRow() - 1, 18).getValues();
    rVals.forEach(function (r) {
      var id = String(r[1] || '').trim();
      var offer = String(r[10] || '').toLowerCase();
      if (!id || offer.indexOf('streak') === -1) return;
      var dt = parseAnyDate_(r[16] || r[7]);
      if (!dt) return;
      var dStr = Utilities.formatDate(dt, tz, 'yyyy-MM-dd');
      if (dStr < STREAK_START_DATE) return;
      if (!lastClaimByUser[id] || dStr > lastClaimByUser[id]) {
        lastClaimByUser[id] = dStr;
      }
    });
  }

  // 3. AllMembers names map
  var nameMap = {};
  var allSh = ss.getSheetByName('AllMembers');
  if (allSh && allSh.getLastRow() > 1) {
    allSh.getRange(2, 1, allSh.getLastRow() - 1, 2).getValues().forEach(function (r) {
      nameMap[String(r[0]).trim()] = String(r[1] || '').trim();
    });
  }

  // 4. Attendance scans gather karo (>= 1 Jan 2027)
  var daysByUser = {};
  var attSh = ss.getSheetByName('Attendance');
  if (attSh && attSh.getLastRow() > 1) {
    attSh.getRange(2, 1, attSh.getLastRow() - 1, 3).getValues().forEach(function (r) {
      var id = String(r[1] || '').trim();
      if (!id || !r[0] || EXCLUDED_STREAK_IDS.indexOf(id) !== -1) return;
      var dStr = r[0] instanceof Date ? Utilities.formatDate(r[0], tz, 'yyyy-MM-dd') : String(r[0]).trim();
      if (dStr < STREAK_START_DATE) return;
      var rawName = String(r[2] || nameMap[id] || 'Member').trim();
      var cleanName = rawName.toLowerCase().replace(/\b\w/g, function (c) { return c.toUpperCase(); });
      if (!daysByUser[id]) daysByUser[id] = { appId: id, name: cleanName, days: {} };
      daysByUser[id].days[dStr] = true;
    });
  }

  function isOffDay(dateObj) {
    var ds = Utilities.formatDate(dateObj, tz, 'yyyy-MM-dd');
    return dateObj.getDay() === 0 || holidayMap[ds] === true;
  }

  function fmtShort(dStr) {
    var p = dStr.split('-');
    return p[2] + '/' + p[1] + '/' + p[0];
  }

  var list = Object.keys(daysByUser).map(function (id) {
    var u = daysByUser[id];
    var claimDate = lastClaimByUser[id] || '';
    var startScan = new Date(STREAK_START_DATE + 'T00:00:00');
    if (claimDate) {
      startScan = new Date(claimDate + 'T00:00:00');
      startScan.setDate(startScan.getDate() + 1);
    }

    var endScan = new Date(todayStr + 'T00:00:00');
    var curStreak = 0, bestStreak = 0, totalDays = 0;
    var lastBrokenDate = '';

    for (var d = new Date(startScan); d <= endScan; d.setDate(d.getDate() + 1)) {
      var ds = Utilities.formatDate(d, tz, 'yyyy-MM-dd');
      if (u.days[ds]) {
        totalDays++;
        curStreak++;
        if (curStreak > bestStreak) bestStreak = curStreak;
      } else if (isOffDay(d)) {
        continue;
      } else if (ds === todayStr) {
        continue;
      } else {
        if (curStreak > 0) lastBrokenDate = ds;
        curStreak = 0;
      }
    }

    var note = '';
    if (claimDate && curStreak === 0) {
      note = '🎉 Offer claimed on ' + fmtShort(claimDate) + ' • Fresh streak started';
    } else if (lastBrokenDate && curStreak === 0) {
      note = '⚠️ Streak reset on ' + fmtShort(lastBrokenDate) + ' (Missed day)';
    } else if (lastBrokenDate) {
      note = 'Last reset: ' + fmtShort(lastBrokenDate);
    } else if (claimDate) {
      note = 'Claimed: ' + fmtShort(claimDate);
    }

    var unlocked = '';
    if (curStreak >= 312) unlocked = '1 Year • 25% OFF';
    else if (curStreak >= 156) unlocked = '6 Months • 25% OFF';
    else if (curStreak >= 78) unlocked = '3 Months • 25% OFF';
    else if (curStreak >= 26) unlocked = '1 Month • 25% OFF';

    return {
      appId: id,
      name: u.name,
      currentStreak: curStreak,
      bestStreak: bestStreak,
      totalDays: totalDays,
      unlocked: unlocked,
      note: note
    };
  });

  list.sort(function (a, b) {
    if (b.currentStreak !== a.currentStreak) return b.currentStreak - a.currentStreak;
    if (b.bestStreak !== a.bestStreak) return b.bestStreak - a.bestStreak;
    return b.totalDays - a.totalDays;
  });

  return jsonResponse({ status: 'success', startDate: STREAK_START_DATE, rankers: list });
}


// ---------- D. SINGLE MEMBER STREAK CHECK (For Portal Lock/Unlock) ----------
function getMemberStreak(ss, appId) {
  var id = String(appId || '').trim();
  if (!id) return jsonResponse({ status: 'error', error: 'App ID required' });

  // Existing getLeaderboard logic ko reuse karke exact member dhoondho
  var res = getLeaderboard(ss);
  var data = JSON.parse(res.getContent());
  var found = (data.rankers || []).filter(function (r) {
    return String(r.appId) === id;
  })[0];

  var cur = found ? found.currentStreak : 0;
  var nextGoal = cur < 26 ? { label: '1 Month', days: 26 }
               : cur < 78 ? { label: '3 Months', days: 78 }
               : cur < 156 ? { label: '6 Months', days: 156 }
               : cur < 312 ? { label: '1 Year', days: 312 }
               : null;

  return jsonResponse({
    status: 'success',
    appId: id,
    currentStreak: cur,
    bestStreak: found ? found.bestStreak : 0,
    unlocked: found ? found.unlocked : '',
    unlockedPlans: {
      '1 month': cur >= 26,
      '3 months': cur >= 78,
      '6 months': cur >= 156,
      '1 year': cur >= 312
    },
    remaining: nextGoal ? (nextGoal.days - cur) : 0,
    nextLabel: nextGoal ? nextGoal.label : 'All Unlocked'
  });
}
