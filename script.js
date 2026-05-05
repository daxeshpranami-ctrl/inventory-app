// ==================== GOOGLE SHEETS CONFIGURATION ====================
const USE_GOOGLE_SHEETS = true;
const SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbwySUXKJCgO1caeIsU5PLp3e1vpEp5nRX4d0EN3mPaFK0gVLDLMMzlebkA40tlgwbhb/exec';
const SYNC_INTERVAL = 60000; // 60 seconds
const CURRENT_USER = 'Admin';

let lastSyncTime = null;
let isSyncing = false;
let materialsData = [];
let inwardData = [];
let consumedData = [];
let currentEditIndex = null;
let currentEditType = null;

// ==================== GOOGLE SHEETS SYNC ====================

async function syncToGoogle(action, data) {
    if (!USE_GOOGLE_SHEETS) return { status: 'success' };
    
    isSyncing = true;
    updateSyncStatus('Syncing...');
    
    try {
        const payload = { action: action, user: CURRENT_USER, ...data };
        
        await fetch(SCRIPT_URL, {
            method: 'POST',
            mode: 'no-cors',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        
        lastSyncTime = new Date();
        updateSyncStatus('Synced ✓');
        isSyncing = false;
        return { status: 'success' };
        
    } catch (error) {
        console.error('Sync error:', error);
        updateSyncStatus('Sync failed ⚠️');
        isSyncing = false;
        return { status: 'error', message: error.message };
    }
}

async function loadFromGoogle() {
    if (!USE_GOOGLE_SHEETS) {
        loadAllData();
        return;
    }
    
    updateSyncStatus('Loading from Google Sheets...');
    
    try {
        const response = await fetch(SCRIPT_URL + '?action=getAllData&user=' + CURRENT_USER);
        const result = await response.json();
        
        if (result.status === 'success') {
            materialsData = result.materials || [];
            inwardData = result.inward || [];
            consumedData = result.consumed || [];
            
            saveToStorage();
            displayMaterialsTable();
            
            lastSyncTime = new Date();
            updateSyncStatus('Loaded from cloud ✓');
            console.log('Data loaded successfully from Google Sheets');
        } else {
            throw new Error(result.message || 'Failed to load data');
        }
        
    } catch (error) {
        console.error('Load error:', error);
        updateSyncStatus('Using local data ⚠️');
        loadAllData();
    }
}

async function pushAllToGoogle() {
    if (!USE_GOOGLE_SHEETS) return;
    
    updateSyncStatus('Pushing all data...');
    
    try {
        await fetch(SCRIPT_URL, {
            method: 'POST',
            mode: 'no-cors',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                action: 'syncAll',
                user: CURRENT_USER,
                materials: materialsData,
                inward: inwardData,
                consumed: consumedData
            })
        });
        
        lastSyncTime = new Date();
        updateSyncStatus('All data synced ✓');
        showAlert('All data synced to Google Sheets!');
        
    } catch (error) {
        console.error('Push error:', error);
        updateSyncStatus('Push failed ⚠️');
        showAlert('Error syncing to Google Sheets');
    }
}

function updateSyncStatus(message) {
    const statusElement = document.getElementById('syncStatus');
    if (statusElement) {
        statusElement.textContent = message;
        if (lastSyncTime) {
            statusElement.title = 'Last synced: ' + lastSyncTime.toLocaleString();
        }
    }
}

let syncTimer = null;

function startAutoSync() {
    if (!USE_GOOGLE_SHEETS) return;
    syncTimer = setInterval(async () => {
        if (!isSyncing) {
            console.log('Auto-syncing...');
            await pushAllToGoogle();
        }
    }, SYNC_INTERVAL);
}

function stopAutoSync() {
    if (syncTimer) {
        clearInterval(syncTimer);
        syncTimer = null;
    }
}

// ==================== INITIALIZATION ====================

document.addEventListener('DOMContentLoaded', async function() {
    console.log('Initializing application...');
    
    updateDateTime();
    setInterval(updateDateTime, 1000);
    
    await loadFromGoogle();
    
    initializeEventListeners();
    populateYearDropdown();
    startAutoSync();
    
    const syncBtn = document.getElementById('syncNowBtn');
    if (syncBtn) {
        syncBtn.addEventListener('click', async function() {
            await pushAllToGoogle();
        });
    }
    
    console.log('Application initialized successfully');
});

function updateDateTime() {
    const now = new Date();
    const dateTimeStr = now.toLocaleString('en-GB', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
    });
    
    const dateTimeElements = document.querySelectorAll('#currentDateTime, #grnDateTime, #consumedDateTime');
    dateTimeElements.forEach(el => {
        if (el) el.value = dateTimeStr;
    });
}

function showTab(tabName) {
    console.log('Switching to tab:', tabName);
    
    const tabs = document.querySelectorAll('.tab-content');
    const buttons = document.querySelectorAll('.tab-btn');
    
    tabs.forEach(tab => tab.classList.remove('active'));
    buttons.forEach(btn => btn.classList.remove('active'));
    
    const selectedTab = document.getElementById(tabName);
    const selectedButton = event.target;
    
    if (selectedTab) {
        selectedTab.classList.add('active');
    }
    
    if (selectedButton) {
        selectedButton.classList.add('active');
    }
    
    // Load data for specific tabs
    if (tabName === 'materials') {
        displayMaterialsTable();
    } else if (tabName === 'inward') {
        generateGRNNumber();
        displayInwardTable();
    } else if (tabName === 'consumed') {
        displayConsumedTable();
    } else if (tabName === 'qa') {
        searchQAStatus();
    }
}

function initializeEventListeners() {
    console.log('Setting up event listeners...');
    
    // Materials Form
    const materialsForm = document.getElementById('materialsForm');
    if (materialsForm) {
        materialsForm.addEventListener('submit', saveMaterial);
    }
    
    const matSearch = document.getElementById('matSearch');
    if (matSearch) {
        matSearch.addEventListener('input', filterMaterialsTable);
    }
    
    // Inward Form
    const inwardForm = document.getElementById('inwardForm');
    if (inwardForm) {
        inwardForm.addEventListener('submit', saveInward);
    }
    
    const inwardMatCode = document.getElementById('inwardMatCode');
    if (inwardMatCode) {
        inwardMatCode.addEventListener('input', handleMatCodeInput);
    }
    
    const supplierName = document.getElementById('supplierName');
    if (supplierName) {
        supplierName.addEventListener('input', generateBatchNumber);
    }
    
    const grnSearch = document.getElementById('grnSearch');
    if (grnSearch) {
        grnSearch.addEventListener('input', filterInwardTable);
    }
    
    // Consumed Form
    const consumedForm = document.getElementById('consumedForm');
    if (consumedForm) {
        consumedForm.addEventListener('submit', saveConsumed);
    }
    
    const consumedMatCode = document.getElementById('consumedMatCode');
    if (consumedMatCode) {
        consumedMatCode.addEventListener('input', handleConsumedMatCodeInput);
    }
    
    const batchSelect = document.getElementById('batchSelect');
    if (batchSelect) {
        batchSelect.addEventListener('change', updateBatchStock);
    }
    
    const consumedSearch = document.getElementById('consumedSearch');
    if (consumedSearch) {
        consumedSearch.addEventListener('input', filterConsumedTable);
    }
    
    const consumptionUOM = document.getElementById('consumptionUOM');
    if (consumptionUOM) {
        consumptionUOM.addEventListener('change', calculateConversion);
    }
    
    const consumedQty = document.getElementById('consumedQty');
    if (consumedQty) {
        consumedQty.addEventListener('input', calculateConversion);
    }
    
    // Reports
    const filterType = document.getElementById('filterType');
    if (filterType) {
        filterType.addEventListener('change', handleFilterTypeChange);
    }
    
    console.log('Event listeners set up successfully');
}

// ==================== UNIT CONVERSION ====================

const CONVERSION_TABLE = {
    'MG': 0.000001, 'G': 0.001, 'KG': 1, 'TONNE': 1000,
    'OZ': 0.0283495, 'LB': 0.453592, 'STONE': 6.35029, 'CWT': 50.8023, 'TON-UK': 1016.05,
    'ML': 0.001, 'CL': 0.01, 'DL': 0.1, 'L': 1, 'DAL': 10, 'HL': 100, 'M3': 1000,
    'FL-OZ': 0.0284131, 'GILL': 0.142065, 'PINT': 0.568261, 'QUART': 1.13652,
    'GALLON': 4.54609, 'BARREL': 163.659, 'FT3': 28.3168, 'YD3': 764.555,
    'MM': 0.001, 'CM': 0.01, 'M': 1, 'KM': 1000,
    'INCH': 0.0254, 'FOOT': 0.3048, 'YARD': 0.9144, 'CHAIN': 20.1168, 'FURLONG': 201.168, 'MILE': 1609.34,
    'MM2': 0.000001, 'CM2': 0.0001, 'M2': 1, 'HECTARE': 10000, 'KM2': 1000000,
    'IN2': 0.00064516, 'FT2': 0.092903, 'YD2': 0.836127, 'ACRE': 4046.86, 'MI2': 2589988
};

function getBaseUnit(uom) {
    const weightUnits = ['MG', 'G', 'KG', 'TONNE', 'OZ', 'LB', 'STONE', 'CWT', 'TON-UK'];
    const volumeUnits = ['ML', 'CL', 'DL', 'L', 'DAL', 'HL', 'M3', 'FL-OZ', 'GILL', 'PINT', 'QUART', 'GALLON', 'BARREL', 'FT3', 'YD3'];
    const lengthUnits = ['MM', 'CM', 'M', 'KM', 'INCH', 'FOOT', 'YARD', 'CHAIN', 'FURLONG', 'MILE'];
    const areaUnits = ['MM2', 'CM2', 'M2', 'HECTARE', 'KM2', 'IN2', 'FT2', 'YD2', 'ACRE', 'MI2'];
    
    if (weightUnits.includes(uom)) return 'KG';
    if (volumeUnits.includes(uom)) return 'L';
    if (lengthUnits.includes(uom)) return 'M';
    if (areaUnits.includes(uom)) return 'M2';
    return uom;
}

function convertUnits(value, fromUOM, toUOM) {
    if (fromUOM === toUOM) return value;
    
    const fromBase = getBaseUnit(fromUOM);
    const toBase = getBaseUnit(toUOM);
    
    if (fromBase !== toBase || !CONVERSION_TABLE[fromUOM] || !CONVERSION_TABLE[toUOM]) {
        return null;
    }
    
    const valueInBase = value * CONVERSION_TABLE[fromUOM];
    return valueInBase / CONVERSION_TABLE[toUOM];
}

function populateCompatibleUOMs(baseUOM) {
    const consumptionUOMSelect = document.getElementById('consumptionUOM');
    if (!consumptionUOMSelect) return;
    
    consumptionUOMSelect.innerHTML = '<option value="">Select UOM for Consumption</option>';
    
    const baseUnit = getBaseUnit(baseUOM);
    const compatibleUnits = [];
    
    for (const [uom] of Object.entries(CONVERSION_TABLE)) {
        if (getBaseUnit(uom) === baseUnit) compatibleUnits.push(uom);
    }
    
    if (compatibleUnits.length === 0) {
        consumptionUOMSelect.innerHTML += `<option value="${baseUOM}">${baseUOM}</option>`;
        return;
    }
    
    compatibleUnits.forEach(uom => {
        const option = document.createElement('option');
        option.value = uom;
        option.textContent = uom + (uom === baseUOM ? ' (Base Unit)' : '');
        if (uom === baseUOM) option.selected = true;
        consumptionUOMSelect.appendChild(option);
    });
}

function calculateConversion() {
    const consumptionUOM = document.getElementById('consumptionUOM');
    const baseUOM = document.getElementById('consumedUOM');
    const consumedQty = document.getElementById('consumedQty');
    const convertedQty = document.getElementById('convertedQty');
    
    if (!consumptionUOM || !baseUOM || !consumedQty || !convertedQty) return;
    
    const consumptionUOMValue = consumptionUOM.value;
    const baseUOMValue = baseUOM.value;
    const qty = parseFloat(consumedQty.value);
    
    if (!consumptionUOMValue || !qty || isNaN(qty)) {
        convertedQty.value = '';
        return;
    }
    
    const convertedValue = convertUnits(qty, consumptionUOMValue, baseUOMValue);
    
    if (convertedValue === null) {
        convertedQty.value = 'Cannot convert';
        return;
    }
    
    convertedQty.value = `${convertedValue.toFixed(4)} ${baseUOMValue} (from ${qty} ${consumptionUOMValue})`;
}

// ==================== MATERIAL CODE GENERATION ====================

function generateMaterialCode() {
    const matType = document.getElementById('matType');
    const matCode = document.getElementById('matCode');
    
    if (!matType || !matCode) return;
    
    const matTypeValue = matType.value;
    
    if (!matTypeValue) {
        matCode.value = '';
        return;
    }
    
    if (currentEditIndex !== null && currentEditType === 'material') return;
    
    const prefixes = { 'RAW': 'RAW', 'PACK': 'PACK', 'CONS': 'CONS', 'SERV': 'SERV', 'GENL': 'GENL' };
    const prefix = prefixes[matTypeValue];
    const existingMaterials = materialsData.filter(m => m.code.startsWith(prefix));
    
    let maxNumber = 0;
    existingMaterials.forEach(material => {
        const num = parseInt(material.code.replace(prefix, ''));
        if (num > maxNumber) maxNumber = num;
    });
    
    const newNumber = maxNumber + 1;
    const newCode = matTypeValue === 'RAW' 
        ? prefix + newNumber.toString().padStart(5, '0')
        : prefix + newNumber.toString().padStart(4, '0');
    
    matCode.value = newCode;
}

// ==================== MATERIALS MASTER ====================

function getTypeFullName(typeCode) {
    const typeNames = {
        'RAW': 'Raw Material', 'PACK': 'Packing Material', 'CONS': 'Consumable',
        'SERV': 'Service', 'GENL': 'General', 'RM': 'Raw Material',
        'PM': 'Packing Material', 'COM': 'Component', 'OTHER': 'Other'
    };
    return typeNames[typeCode] || typeCode;
}

async function saveMaterial(e) {
    e.preventDefault();
    console.log('Saving material...');
    
    const matType = document.getElementById('matType').value;
    const matCode = document.getElementById('matCode').value;
    
    if (!matType) {
        showAlert('Please select Material Type first!');
        return;
    }
    
    if (!matCode) {
        showAlert('Material code not generated. Please select type again.');
        generateMaterialCode();
        return;
    }
    
    const material = {
        code: matCode,
        details: document.getElementById('matDetails').value,
        uom: document.getElementById('matUOM').value,
        type: matType,
        minStock: parseFloat(document.getElementById('matMinStock').value),
        maxStock: parseFloat(document.getElementById('matMaxStock').value),
        currentStock: 0
    };
    
    if (material.minStock >= material.maxStock) {
        showAlert('Min stock must be less than Max stock!');
        return;
    }
    
    if (currentEditIndex !== null && currentEditType === 'material') {
        materialsData[currentEditIndex] = material;
        await syncToGoogle('updateMaterial', { material });
        showAlert('Material updated successfully!');
        currentEditIndex = null;
        currentEditType = null;
        document.querySelector('#materialsForm button[type="submit"]').style.display = 'inline-block';
        document.getElementById('matEditBtn').style.display = 'none';
    } else {
        if (materialsData.findIndex(m => m.code === material.code) !== -1) {
            showAlert('Material code already exists!');
            return;
        }
        
        materialsData.push(material);
        await syncToGoogle('saveMaterial', { material });
        showAlert('Material saved successfully!');
    }
    
    saveToStorage();
    resetMaterialForm();
    displayMaterialsTable();
}

function displayMaterialsTable() {
    const tbody = document.getElementById('materialsTableBody');
    if (!tbody) return;
    
    tbody.innerHTML = '';
    
    materialsData.forEach((material, index) => {
        const stock = calculateCurrentStock(material.code);
        material.currentStock = stock;
        
        let status = 'Normal', statusClass = 'status-normal';
        
        if (stock < material.minStock) {
            status = 'Low Stock';
            statusClass = 'status-low';
        } else if (stock > material.maxStock) {
            status = 'Excess Stock';
            statusClass = 'status-high';
        }
        
        tbody.innerHTML += `
            <tr>
                <td><strong>${material.code}</strong></td>
                <td>${getTypeFullName(material.type)}</td>
                <td>${material.details}</td>
                <td>${material.uom}</td>
                <td>${material.minStock}</td>
                <td>${material.maxStock}</td>
                <td><strong>${stock.toFixed(2)}</strong></td>
                <td><span class="status-badge ${statusClass}">${status}</span></td>
                <td>
                    <button class="btn btn-edit" onclick="editMaterial(${index})">Edit</button>
                    <button class="btn btn-delete" onclick="deleteMaterial(${index})">Delete</button>
                </td>
            </tr>
        `;
    });
}

function calculateCurrentStock(matCode) {
    const totalInward = inwardData
        .filter(item => item.matCode === matCode && item.qaApproval === 'YES')
        .reduce((sum, item) => sum + parseFloat(item.qty), 0);
    
    const totalConsumed = consumedData
        .filter(item => item.matCode === matCode)
        .reduce((sum, item) => sum + parseFloat(item.qtyInBaseUnit || item.qty), 0);
    
    return totalInward - totalConsumed;
}

function editMaterial(index) {
    const material = materialsData[index];
    
    currentEditIndex = index;
    currentEditType = 'material';
    
    document.getElementById('matType').value = material.type;
    document.getElementById('matCode').value = material.code;
    document.getElementById('matDetails').value = material.details;
    document.getElementById('matUOM').value = material.uom;
    document.getElementById('matMinStock').value = material.minStock;
    document.getElementById('matMaxStock').value = material.maxStock;
    
    document.querySelector('#materialsForm button[type="submit"]').style.display = 'none';
    document.getElementById('matEditBtn').style.display = 'inline-block';
    document.getElementById('matEditBtn').onclick = (e) => {
        e.preventDefault();
        saveMaterial(new Event('submit'));
    };
    
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function deleteMaterial(index) {
    if (!confirm('Are you sure you want to delete this material?')) return;
    
    const code = materialsData[index].code;
    materialsData.splice(index, 1);
    saveToStorage();
    await syncToGoogle('deleteMaterial', { code });
    displayMaterialsTable();
    showAlert('Material deleted successfully!');
}

function resetMaterialForm() {
    const form = document.getElementById('materialsForm');
    if (form) form.reset();
    
    const matCode = document.getElementById('matCode');
    if (matCode) matCode.value = '';
    
    currentEditIndex = null;
    currentEditType = null;
    
    const submitBtn = document.querySelector('#materialsForm button[type="submit"]');
    const editBtn = document.getElementById('matEditBtn');
    
    if (submitBtn) submitBtn.style.display = 'inline-block';
    if (editBtn) editBtn.style.display = 'none';
}

function filterMaterialsTable() {
    const searchTerm = document.getElementById('matSearch').value.toLowerCase();
    document.querySelectorAll('#materialsTableBody tr').forEach(row => {
        row.style.display = row.textContent.toLowerCase().includes(searchTerm) ? '' : 'none';
    });
}

// ==================== STOCK INWARD ====================

function generateGRNNumber() {
    const grnNo = document.getElementById('grnNo');
    if (!grnNo) return;
    
    const now = new Date();
    const year = now.getFullYear().toString().substr(-2);
    const month = (now.getMonth() + 1).toString().padStart(2, '0');
    const count = (inwardData.length + 1).toString().padStart(4, '0');
    grnNo.value = `GRN${year}${month}${count}`;
}

function handleMatCodeInput(e) {
    const input = e.target.value.toUpperCase();
    const suggestions = document.getElementById('matCodeSuggestions');
    
    if (!suggestions) return;
    
    if (input.length >= 3) {
        const matches = materialsData.filter(m => 
            m.code.includes(input) || m.details.toUpperCase().includes(input)
        );
        
        if (matches.length > 0) {
            suggestions.innerHTML = matches.map(m => 
                `<div class="suggestion-item" onclick="selectMaterial('${m.code}', 'inward')">${m.code} - ${m.details}</div>`
            ).join('');
            suggestions.classList.add('active');
        } else {
            suggestions.classList.remove('active');
        }
    } else {
        suggestions.classList.remove('active');
    }
}

function selectMaterial(code, type) {
    const material = materialsData.find(m => m.code === code);
    if (!material) return;
    
    if (type === 'inward') {
        document.getElementById('inwardMatCode').value = material.code;
        document.getElementById('inwardMatDetails').value = material.details;
        document.getElementById('inwardUOM').value = material.uom;
        document.getElementById('matCodeSuggestions').classList.remove('active');
    } else if (type === 'consumed') {
        document.getElementById('consumedMatCode').value = material.code;
        document.getElementById('consumedMatDetails').value = material.details;
        document.getElementById('consumedUOM').value = material.uom;
        document.getElementById('consumedMatCodeSuggestions').classList.remove('active');
        updateBatchesForMaterial(material.code);
        updateTotalStock(material.code);
        populateCompatibleUOMs(material.uom);
    }
}

function generateBatchNumber() {
    const supplier = document.getElementById('supplierName').value;
    const batchNumber = document.getElementById('batchNumber');
    
    if (!supplier || !batchNumber) return;
    
    const now = new Date();
    const month = now.toLocaleString('en-US', { month: 'short' }).toUpperCase();
    const year = now.getFullYear().toString().substr(-2);
    const supplierCode = supplier.substr(0, 3).toUpperCase();
    
    batchNumber.value = `${supplierCode}-${month}${year}`;
}

async function saveInward(e) {
    e.preventDefault();
    console.log('Saving inward...');
    
    const inward = {
        grnNo: document.getElementById('grnNo').value,
        dateTime: document.getElementById('grnDateTime').value,
        matCode: document.getElementById('inwardMatCode').value,
        matDetails: document.getElementById('inwardMatDetails').value,
        qty: parseFloat(document.getElementById('inwardQty').value),
        uom: document.getElementById('inwardUOM').value,
        supplier: document.getElementById('supplierName').value,
        invoiceNo: document.getElementById('invoiceNo').value,
        invoiceDate: document.getElementById('invoiceDate').value,
        receivedBy: document.getElementById('receivedBy').value,
        storageLocation: document.getElementById('storageLocation').value,
        qaApproval: document.getElementById('qaApproval').value,
        batchNumber: document.getElementById('batchNumber').value,
        remarks: document.getElementById('inwardRemarks').value,
        consumedQty: 0
    };
    
    if (currentEditIndex !== null && currentEditType === 'inward') {
        inwardData[currentEditIndex] = inward;
        await syncToGoogle('updateInward', { inward });
        showAlert('GRN updated successfully!');
        currentEditIndex = null;
        currentEditType = null;
    } else {
        inwardData.push(inward);
        await syncToGoogle('saveInward', { inward });
        showAlert('GRN saved successfully!');
    }
    
    saveToStorage();
    resetInwardForm();
    displayInwardTable();
    displayMaterialsTable();
}

function displayInwardTable() {
    const tbody = document.getElementById('inwardTableBody');
    if (!tbody) return;
    
    tbody.innerHTML = '';
    
    [...inwardData].reverse().slice(0, 50).forEach((item, index) => {
        const actualIndex = inwardData.length - 1 - index;
        const qaStatus = item.qaApproval === 'YES' ? 'status-approved' : 
                        item.qaApproval === 'NO' ? 'status-rejected' : 'status-pending';
        const qaText = item.qaApproval || 'Pending';
        
        tbody.innerHTML += `
            <tr>
                <td>${item.grnNo}</td>
                <td>${new Date(item.dateTime).toLocaleDateString()}</td>
                <td>${item.matCode}<br><small>${item.matDetails}</small></td>
                <td>${item.qty} ${item.uom}</td>
                <td>${item.supplier}</td>
                <td>${item.batchNumber}</td>
                <td><span class="status-badge ${qaStatus}">${qaText}</span></td>
                <td>
                    <button class="btn btn-edit" onclick="editInward(${actualIndex})">Edit</button>
                    <button class="btn btn-delete" onclick="deleteInward(${actualIndex})">Delete</button>
                </td>
            </tr>
        `;
    });
}

function editInward(index) {
    const item = inwardData[index];
    
    document.getElementById('grnNo').value = item.grnNo;
    document.getElementById('grnDateTime').value = item.dateTime;
    document.getElementById('inwardMatCode').value = item.matCode;
    document.getElementById('inwardMatDetails').value = item.matDetails;
    document.getElementById('inwardQty').value = item.qty;
    document.getElementById('inwardUOM').value = item.uom;
    document.getElementById('supplierName').value = item.supplier;
    document.getElementById('invoiceNo').value = item.invoiceNo;
    document.getElementById('invoiceDate').value = item.invoiceDate;
    document.getElementById('receivedBy').value = item.receivedBy;
    document.getElementById('storageLocation').value = item.storageLocation;
    document.getElementById('qaApproval').value = item.qaApproval;
    document.getElementById('batchNumber').value = item.batchNumber;
    document.getElementById('inwardRemarks').value = item.remarks;
    
    currentEditIndex = index;
    currentEditType = 'inward';
    document.querySelector('#inwardForm button[type="submit"]').style.display = 'none';
    document.getElementById('inwardEditBtn').style.display = 'inline-block';
    document.getElementById('inwardEditBtn').onclick = () => {
        saveInward(new Event('submit'));
        document.getElementById('inwardEditBtn').style.display = 'none';
        document.querySelector('#inwardForm button[type="submit"]').style.display = 'inline-block';
    };
    
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function deleteInward(index) {
    if (!confirm('Are you sure you want to delete this GRN entry?')) return;
    
    const grnNo = inwardData[index].grnNo;
    inwardData.splice(index, 1);
    saveToStorage();
    await syncToGoogle('deleteInward', { grnNo });
    displayInwardTable();
    displayMaterialsTable();
    showAlert('GRN deleted successfully!');
}

function resetInwardForm() {
    const form = document.getElementById('inwardForm');
    if (form) form.reset();
    
    generateGRNNumber();
    updateDateTime();
    currentEditIndex = null;
    currentEditType = null;
    
    const submitBtn = document.querySelector('#inwardForm button[type="submit"]');
    const editBtn = document.getElementById('inwardEditBtn');
    
    if (submitBtn) submitBtn.style.display = 'inline-block';
    if (editBtn) editBtn.style.display = 'none';
}

function filterInwardTable() {
    const searchTerm = document.getElementById('grnSearch').value.toLowerCase();
    document.querySelectorAll('#inwardTableBody tr').forEach(row => {
        row.style.display = row.textContent.toLowerCase().includes(searchTerm) ? '' : 'none';
    });
}

// ==================== MATERIALS CONSUMED ====================

function handleConsumedMatCodeInput(e) {
    const input = e.target.value.toUpperCase();
    const suggestions = document.getElementById('consumedMatCodeSuggestions');
    
    if (!suggestions) return;
    
    if (input.length >= 3) {
        const matches = materialsData.filter(m => 
            m.code.includes(input) || m.details.toUpperCase().includes(input)
        );
        
        if (matches.length > 0) {
            suggestions.innerHTML = matches.map(m => 
                `<div class="suggestion-item" onclick="selectMaterial('${m.code}', 'consumed')">${m.code} - ${m.details}</div>`
            ).join('');
            suggestions.classList.add('active');
        } else {
            suggestions.classList.remove('active');
        }
    } else {
        suggestions.classList.remove('active');
    }
}

function updateBatchesForMaterial(matCode) {
    const batchSelect = document.getElementById('batchSelect');
    if (!batchSelect) return;
    
    batchSelect.innerHTML = '<option value="">Select Batch</option>';
    
    const batches = inwardData
        .filter(item => item.matCode === matCode && item.qaApproval === 'YES')
        .map(item => {
            const consumed = consumedData
                .filter(c => c.batchNumber === item.batchNumber)
                .reduce((sum, c) => sum + parseFloat(c.qtyInBaseUnit || c.qty), 0);
            
            return { ...item, availableQty: parseFloat(item.qty) - consumed };
        })
        .filter(batch => batch.availableQty > 0)
        .sort((a, b) => new Date(a.dateTime) - new Date(b.dateTime));
    
    batches.forEach(batch => {
        const option = document.createElement('option');
        option.value = batch.batchNumber;
        option.textContent = `${batch.batchNumber} - Available: ${batch.availableQty.toFixed(2)} ${batch.uom}`;
        option.dataset.available = batch.availableQty;
        option.dataset.uom = batch.uom;
        batchSelect.appendChild(option);
    });
}

function updateBatchStock() {
    const batchSelect = document.getElementById('batchSelect');
    const batchStock = document.getElementById('batchStock');
    
    if (!batchSelect || !batchStock) return;
    
    const selectedOption = batchSelect.options[batchSelect.selectedIndex];
    
    if (selectedOption && selectedOption.value) {
        batchStock.value = `${parseFloat(selectedOption.dataset.available).toFixed(2)} ${selectedOption.dataset.uom}`;
    } else {
        batchStock.value = '';
    }
}

function updateTotalStock(matCode) {
    const totalStock = calculateCurrentStock(matCode);
    const material = materialsData.find(m => m.code === matCode);
    const totalAvailableStock = document.getElementById('totalAvailableStock');
    
    if (totalAvailableStock && material) {
        totalAvailableStock.value = `${totalStock.toFixed(2)} ${material.uom}`;
    }
}

async function saveConsumed(e) {
    e.preventDefault();
    console.log('Saving consumed...');
    
    const batchSelect = document.getElementById('batchSelect');
    const selectedOption = batchSelect.options[batchSelect.selectedIndex];
    const consumptionUOM = document.getElementById('consumptionUOM').value;
    const baseUOM = document.getElementById('consumedUOM').value;
    const consumedQty = parseFloat(document.getElementById('consumedQty').value);
    
    const qtyInBaseUnit = convertUnits(consumedQty, consumptionUOM, baseUOM);
    
    if (qtyInBaseUnit === null) {
        showAlert('Cannot convert between selected units!');
        return;
    }
    
    const availableQty = parseFloat(selectedOption.dataset.available);
    
    if (qtyInBaseUnit > availableQty) {
        showAlert(`Consumed quantity (${qtyInBaseUnit.toFixed(2)} ${baseUOM}) exceeds available (${availableQty} ${baseUOM})!`);
        return;
    }
    
    const consumed = {
        dateTime: document.getElementById('consumedDateTime').value,
        matCode: document.getElementById('consumedMatCode').value,
        matDetails: document.getElementById('consumedMatDetails').value,
        uom: consumptionUOM,
        baseUOM: baseUOM,
        batchNumber: batchSelect.value,
        qty: consumedQty,
        qtyInBaseUnit: qtyInBaseUnit,
        entryBy: document.getElementById('entryBy').value,
        remarks: document.getElementById('consumedRemarks').value
    };
    
    if (currentEditIndex !== null && currentEditType === 'consumed') {
        consumedData[currentEditIndex] = consumed;
        await syncToGoogle('updateConsumed', { consumed });
        showAlert('Consumption updated successfully!');
        currentEditIndex = null;
        currentEditType = null;
    } else {
        consumedData.push(consumed);
        await syncToGoogle('saveConsumed', { consumed });
        showAlert('Consumption saved successfully!');
    }
    
    saveToStorage();
    resetConsumedForm();
    displayConsumedTable();
    displayMaterialsTable();
}

function displayConsumedTable() {
    const tbody = document.getElementById('consumedTableBody');
    if (!tbody) return;
    
    tbody.innerHTML = '';
    
    [...consumedData].reverse().slice(0, 50).forEach((item, index) => {
        const actualIndex = consumedData.length - 1 - index;
        const qtyInBase = item.qtyInBaseUnit || item.qty;
        
        tbody.innerHTML += `
            <tr>
                <td>${new Date(item.dateTime).toLocaleDateString()}</td>
                <td>${item.matCode}</td>
                <td>${item.matDetails}</td>
                <td>${item.batchNumber}</td>
                <td>${item.qty} ${item.uom}${item.uom !== item.baseUOM ? '<br><small>(≈ ' + qtyInBase.toFixed(2) + ' ' + (item.baseUOM || item.uom) + ')</small>' : ''}</td>
                <td>${item.baseUOM || item.uom}</td>
                <td>${item.entryBy}</td>
                <td>
                    <button class="btn btn-edit" onclick="editConsumed(${actualIndex})">Edit</button>
                    <button class="btn btn-delete" onclick="deleteConsumed(${actualIndex})">Delete</button>
                </td>
            </tr>
        `;
    });
}

function editConsumed(index) {
    const item = consumedData[index];
    
    document.getElementById('consumedDateTime').value = item.dateTime;
    document.getElementById('consumedMatCode').value = item.matCode;
    document.getElementById('consumedMatDetails').value = item.matDetails;
    document.getElementById('consumedUOM').value = item.baseUOM || item.uom;
    document.getElementById('consumedQty').value = item.qty;
    document.getElementById('entryBy').value = item.entryBy;
    document.getElementById('consumedRemarks').value = item.remarks;
    
    updateBatchesForMaterial(item.matCode);
    updateTotalStock(item.matCode);
    populateCompatibleUOMs(item.baseUOM || item.uom);
    document.getElementById('batchSelect').value = item.batchNumber;
    document.getElementById('consumptionUOM').value = item.uom;
    updateBatchStock();
    calculateConversion();
    
    currentEditIndex = index;
    currentEditType = 'consumed';
    document.querySelector('#consumedForm button[type="submit"]').style.display = 'none';
    document.getElementById('consumedEditBtn').style.display = 'inline-block';
    document.getElementById('consumedEditBtn').onclick = () => {
        saveConsumed(new Event('submit'));
        document.getElementById('consumedEditBtn').style.display = 'none';
        document.querySelector('#consumedForm button[type="submit"]').style.display = 'inline-block';
    };
    
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function deleteConsumed(index) {
    if (!confirm('Are you sure you want to delete this consumption entry?')) return;
    
    const item = consumedData[index];
    consumedData.splice(index, 1);
    saveToStorage();
    await syncToGoogle('deleteConsumed', { 
        dateTime: item.dateTime,
        matCode: item.matCode,
        batchNumber: item.batchNumber
    });
    displayConsumedTable();
    displayMaterialsTable();
    showAlert('Consumption deleted successfully!');
}

function resetConsumedForm() {
    const form = document.getElementById('consumedForm');
    if (form) form.reset();
    
    updateDateTime();
    
    const batchSelect = document.getElementById('batchSelect');
    if (batchSelect) batchSelect.innerHTML = '<option value="">Select Batch</option>';
    
    const consumptionUOM = document.getElementById('consumptionUOM');
    if (consumptionUOM) consumptionUOM.innerHTML = '<option value="">Select UOM for Consumption</option>';
    
    const convertedQty = document.getElementById('convertedQty');
    if (convertedQty) convertedQty.value = '';
    
    currentEditIndex = null;
    currentEditType = null;
    
    const submitBtn = document.querySelector('#consumedForm button[type="submit"]');
    const editBtn = document.getElementById('consumedEditBtn');
    
    if (submitBtn) submitBtn.style.display = 'inline-block';
    if (editBtn) editBtn.style.display = 'none';
}

function filterConsumedTable() {
    const searchTerm = document.getElementById('consumedSearch').value.toLowerCase();
    document.querySelectorAll('#consumedTableBody tr').forEach(row => {
        row.style.display = row.textContent.toLowerCase().includes(searchTerm) ? '' : 'none';
    });
}

// ==================== REPORTS ====================

function handleFilterTypeChange() {
    const filterType = document.getElementById('filterType').value;
    
    ['dateRangeFilter', 'monthFilter', 'yearFilter', 'materialFilter', 'supplierFilter']
        .forEach(id => {
            const element = document.getElementById(id);
            if (element) element.style.display = 'none';
        });
    
    const showMap = {
        'date': 'dateRangeFilter',
        'month': 'monthFilter',
        'year': 'yearFilter',
        'material': 'materialFilter',
        'supplier': 'supplierFilter'
    };
    
    if (showMap[filterType]) {
        const element = document.getElementById(showMap[filterType]);
        if (element) element.style.display = 'flex';
        
        if (filterType === 'material') populateMaterialDropdown();
        if (filterType === 'supplier') populateSupplierDropdown();
    }
}

function populateYearDropdown() {
    const yearSelect = document.getElementById('yearSelect');
    if (!yearSelect) return;
    
    const currentYear = new Date().getFullYear();
    
    for (let i = currentYear; i >= currentYear - 5; i--) {
        yearSelect.innerHTML += `<option value="${i}">${i}</option>`;
    }
}

function populateMaterialDropdown() {
    const materialSelect = document.getElementById('materialSelect');
    if (!materialSelect) return;
    
    materialSelect.innerHTML = '<option value="">All Materials</option>';
    
    materialsData.forEach(material => {
        materialSelect.innerHTML += `<option value="${material.code}">${material.code} - ${material.details}</option>`;
    });
}

function populateSupplierDropdown() {
    const supplierSelect = document.getElementById('supplierSelect');
    if (!supplierSelect) return;
    
    supplierSelect.innerHTML = '<option value="">All Suppliers</option>';
    
    [...new Set(inwardData.map(item => item.supplier))].forEach(supplier => {
        supplierSelect.innerHTML += `<option value="${supplier}">${supplier}</option>`;
    });
}

function generateReport() {
    const reportType = document.getElementById('reportType').value;
    const filterType = document.getElementById('filterType').value;
    
    if (reportType === 'inventory') {
        generateInventoryReport(filterType);
    } else if (reportType === 'inward') {
        displayInwardReport(filterInwardData(filterType));
    } else if (reportType === 'consumed') {
        displayConsumedReport(filterConsumedData(filterType));
    }
}

function filterInwardData(filterType) {
    let filtered = [...inwardData];
    
    if (filterType === 'date') {
        const fromDate = new Date(document.getElementById('fromDate').value);
        const toDate = new Date(document.getElementById('toDate').value);
        filtered = filtered.filter(item => {
            const itemDate = new Date(item.dateTime);
            return itemDate >= fromDate && itemDate <= toDate;
        });
    } else if (filterType === 'month') {
        const monthValue = document.getElementById('monthSelect').value;
        filtered = filtered.filter(item => 
            new Date(item.dateTime).toISOString().substr(0, 7) === monthValue
        );
    } else if (filterType === 'year') {
        const year = document.getElementById('yearSelect').value;
        filtered = filtered.filter(item => 
            new Date(item.dateTime).getFullYear().toString() === year
        );
    } else if (filterType === 'material') {
        const matCode = document.getElementById('materialSelect').value;
        if (matCode) filtered = filtered.filter(item => item.matCode === matCode);
    } else if (filterType === 'supplier') {
        const supplier = document.getElementById('supplierSelect').value;
        if (supplier) filtered = filtered.filter(item => item.supplier === supplier);
    }
    
    return filtered;
}

function filterConsumedData(filterType) {
    let filtered = [...consumedData];
    
    if (filterType === 'date') {
        const fromDate = new Date(document.getElementById('fromDate').value);
        const toDate = new Date(document.getElementById('toDate').value);
        filtered = filtered.filter(item => {
            const itemDate = new Date(item.dateTime);
            return itemDate >= fromDate && itemDate <= toDate;
        });
    } else if (filterType === 'month') {
        const monthValue = document.getElementById('monthSelect').value;
        filtered = filtered.filter(item => 
            new Date(item.dateTime).toISOString().substr(0, 7) === monthValue
        );
    } else if (filterType === 'year') {
        const year = document.getElementById('yearSelect').value;
        filtered = filtered.filter(item => 
            new Date(item.dateTime).getFullYear().toString() === year
        );
    } else if (filterType === 'material') {
        const matCode = document.getElementById('materialSelect').value;
        if (matCode) filtered = filtered.filter(item => item.matCode === matCode);
    }
    
    return filtered;
}

function generateInventoryReport(filterType) {
    const container = document.getElementById('reportTableContainer');
    if (!container) return;
    
    document.getElementById('reportTitle').textContent = 'Inventory Report';
    
    let filteredMaterials = [...materialsData];
    
    if (filterType === 'material') {
        const matCode = document.getElementById('materialSelect').value;
        if (matCode) filteredMaterials = filteredMaterials.filter(m => m.code === matCode);
    }
    
    let tableHTML = `
        <table>
            <thead>
                <tr>
                    <th>Code</th><th>Type</th><th>Details</th><th>UOM</th>
                    <th>Total Inward</th><th>Total Consumed</th><th>Current Stock</th>
                    <th>Min</th><th>Max</th><th>Status</th>
                </tr>
            </thead>
            <tbody>
    `;
    
    filteredMaterials.forEach(material => {
        const totalInward = inwardData
            .filter(i => i.matCode === material.code && i.qaApproval === 'YES')
            .reduce((sum, i) => sum + parseFloat(i.qty), 0);
        
        const totalConsumed = consumedData
            .filter(c => c.matCode === material.code)
            .reduce((sum, c) => sum + parseFloat(c.qtyInBaseUnit || c.qty), 0);
        
        const currentStock = totalInward - totalConsumed;
        
        let status = 'Normal', statusClass = 'status-normal';
        if (currentStock < material.minStock) {
            status = 'Low Stock';
            statusClass = 'status-low';
        } else if (currentStock > material.maxStock) {
            status = 'Excess Stock';
            statusClass = 'status-high';
        }
        
        tableHTML += `
            <tr>
                <td><strong>${material.code}</strong></td>
                <td>${getTypeFullName(material.type)}</td>
                <td>${material.details}</td>
                <td>${material.uom}</td>
                <td>${totalInward.toFixed(2)}</td>
                <td>${totalConsumed.toFixed(2)}</td>
                <td><strong>${currentStock.toFixed(2)}</strong></td>
                <td>${material.minStock}</td>
                <td>${material.maxStock}</td>
                <td><span class="status-badge ${statusClass}">${status}</span></td>
            </tr>
        `;
    });
    
    container.innerHTML = tableHTML + '</tbody></table>';
}

function displayInwardReport(data) {
    const container = document.getElementById('reportTableContainer');
    if (!container) return;
    
    document.getElementById('reportTitle').textContent = 'Stock Inward Report';
    
    let tableHTML = `
        <table>
            <thead>
                <tr>
                    <th>GRN No</th><th>Date</th><th>Material</th><th>Details</th>
                    <th>Qty</th><th>UOM</th><th>Supplier</th><th>Invoice</th>
                    <th>Batch</th><th>QA Status</th>
                </tr>
            </thead>
            <tbody>
    `;
    
    let totalQty = 0;
    
    data.forEach(item => {
        totalQty += parseFloat(item.qty);
        const qaStatus = item.qaApproval === 'YES' ? 'status-approved' : 
                        item.qaApproval === 'NO' ? 'status-rejected' : 'status-pending';
        const qaText = item.qaApproval || 'Pending';
        
        tableHTML += `
            <tr>
                <td>${item.grnNo}</td>
                <td>${new Date(item.dateTime).toLocaleDateString()}</td>
                <td>${item.matCode}</td>
                <td>${item.matDetails}</td>
                <td>${item.qty}</td>
                <td>${item.uom}</td>
                <td>${item.supplier}</td>
                <td>${item.invoiceNo}</td>
                <td>${item.batchNumber}</td>
                <td><span class="status-badge ${qaStatus}">${qaText}</span></td>
            </tr>
        `;
    });
    
    tableHTML += `
            <tr style="background:#f8f9fa; font-weight:bold;">
                <td colspan="4">Total: ${data.length} entries</td>
                <td>${totalQty.toFixed(2)}</td>
                <td colspan="5"></td>
            </tr>
        </tbody></table>
    `;
    
    container.innerHTML = tableHTML;
}

function displayConsumedReport(data) {
    const container = document.getElementById('reportTableContainer');
    if (!container) return;
    
    document.getElementById('reportTitle').textContent = 'Materials Consumed Report';
    
    let tableHTML = `
        <table>
            <thead>
                <tr>
                    <th>Date</th><th>Material</th><th>Details</th><th>Batch</th>
                    <th>Qty</th><th>UOM</th><th>Base Qty</th><th>Entry By</th><th>Remarks</th>
                </tr>
            </thead>
            <tbody>
    `;
    
    let totalQty = 0;
    
    data.forEach(item => {
        totalQty += parseFloat(item.qtyInBaseUnit || item.qty);
        
        tableHTML += `
            <tr>
                <td>${new Date(item.dateTime).toLocaleDateString()}</td>
                <td>${item.matCode}</td>
                <td>${item.matDetails}</td>
                <td>${item.batchNumber}</td>
                <td>${item.qty}</td>
                <td>${item.uom}</td>
                <td>${(item.qtyInBaseUnit || item.qty).toFixed(2)} ${item.baseUOM || item.uom}</td>
                <td>${item.entryBy}</td>
                <td>${item.remarks || '-'}</td>
            </tr>
        `;
    });
    
    tableHTML += `
            <tr style="background:#f8f9fa; font-weight:bold;">
                <td colspan="4">Total: ${data.length} entries</td>
                <td colspan="2"></td>
                <td>${totalQty.toFixed(2)}</td>
                <td colspan="2"></td>
            </tr>
        </tbody></table>
    `;
    
    container.innerHTML = tableHTML;
}

function exportReport() {
    showAlert('Export: Use browser Print > Save as PDF');
}

// ==================== QA STATUS ====================

function searchQAStatus() {
    const qaSearchType = document.getElementById('qaSearchType');
    const qaSearchValue = document.getElementById('qaSearchValue');
    const qaStatusFilter = document.getElementById('qaStatusFilter');
    const stockMovedFilter = document.getElementById('stockMovedFilter');
    
    if (!qaSearchType || !qaSearchValue || !qaStatusFilter || !stockMovedFilter) return;
    
    const searchType = qaSearchType.value;
    const searchValue = qaSearchValue.value.toUpperCase();
    const qaStatus = qaStatusFilter.value;
    const stockMoved = stockMovedFilter.value;
    
    let filtered = [...inwardData];
    
    if (searchValue) {
        filtered = filtered.filter(item => 
            searchType === 'material' ? item.matCode.includes(searchValue) : item.grnNo.includes(searchValue)
        );
    }
    
    if (qaStatus !== 'all') {
        filtered = filtered.filter(item => item.qaApproval === qaStatus);
    }
    
    displayQATable(filtered, stockMoved);
}

function displayQATable(data, stockMoved) {
    const tbody = document.getElementById('qaTableBody');
    if (!tbody) return;
    
    tbody.innerHTML = '';
    
    data.forEach(item => {
        const consumed = consumedData
            .filter(c => c.batchNumber === item.batchNumber)
            .reduce((sum, c) => sum + parseFloat(c.qtyInBaseUnit || c.qty), 0);
        
        const available = parseFloat(item.qty) - consumed;
        
        if ((stockMoved === 'available' && available <= 0) || 
            (stockMoved === 'consumed' && available > 0)) return;
        
        const qaStatusClass = item.qaApproval === 'YES' ? 'status-approved' : 
                            item.qaApproval === 'NO' ? 'status-rejected' : 'status-pending';
        const qaText = item.qaApproval || 'Pending';
        
        const actualIndex = inwardData.findIndex(i => i.grnNo === item.grnNo);
        
        tbody.innerHTML += `
            <tr>
                <td>${item.grnNo}</td>
                <td>${new Date(item.dateTime).toLocaleDateString()}</td>
                <td>${item.matCode}</td>
                <td>${item.matDetails}</td>
                <td>${item.batchNumber}</td>
                <td>${item.qty}</td>
                <td>${consumed.toFixed(2)}</td>
                <td><strong>${available.toFixed(2)}</strong></td>
                <td><span class="status-badge ${qaStatusClass}">${qaText}</span></td>
                <td>${item.supplier}</td>
                <td>
                    ${!item.qaApproval ? `
                        <button class="btn btn-save" onclick="updateQAStatus(${actualIndex}, 'YES')">Approve</button>
                        <button class="btn btn-delete" onclick="updateQAStatus(${actualIndex}, 'NO')">Reject</button>
                    ` : '-'}
                </td>
            </tr>
        `;
    });
}

async function updateQAStatus(index, status) {
    inwardData[index].qaApproval = status;
    saveToStorage();
    await syncToGoogle('updateInward', { inward: inwardData[index] });
    searchQAStatus();
    displayMaterialsTable();
    showAlert(`QA Status: ${status === 'YES' ? 'Approved ✓' : 'Rejected ✗'}`);
}

function resetQASearch() {
    const qaSearchValue = document.getElementById('qaSearchValue');
    const qaStatusFilter = document.getElementById('qaStatusFilter');
    const stockMovedFilter = document.getElementById('stockMovedFilter');
    
    if (qaSearchValue) qaSearchValue.value = '';
    if (qaStatusFilter) qaStatusFilter.value = 'all';
    if (stockMovedFilter) stockMovedFilter.value = 'all';
    
    searchQAStatus();
}

// ==================== DATA PERSISTENCE ====================

function saveToStorage() {
    try {
        localStorage.setItem('materialsData', JSON.stringify(materialsData));
        localStorage.setItem('inwardData', JSON.stringify(inwardData));
        localStorage.setItem('consumedData', JSON.stringify(consumedData));
        console.log('Data saved to localStorage');
    } catch (error) {
        console.error('Error saving to localStorage:', error);
    }
}

function loadAllData() {
    try {
        const saved = {
            materials: localStorage.getItem('materialsData'),
            inward: localStorage.getItem('inwardData'),
            consumed: localStorage.getItem('consumedData')
        };
        
        if (saved.materials) materialsData = JSON.parse(saved.materials);
        if (saved.inward) inwardData = JSON.parse(saved.inward);
        if (saved.consumed) consumedData = JSON.parse(saved.consumed);
        
        displayMaterialsTable();
        console.log('Data loaded from localStorage');
    } catch (error) {
        console.error('Error loading from localStorage:', error);
    }
}

// ==================== UTILITIES ====================

function showAlert(message) {
    const alertModal = document.getElementById('alertModal');
    const alertMessage = document.getElementById('alertMessage');
    
    if (alertModal && alertMessage) {
        alertMessage.textContent = message;
        alertModal.style.display = 'block';
        setTimeout(() => closeAlert(), 3000);
    }
    
    console.log('Alert:', message);
}

function closeAlert() {
    const alertModal = document.getElementById('alertModal');
    if (alertModal) {
        alertModal.style.display = 'none';
    }
}

// Close suggestions when clicking outside
document.addEventListener('click', function(e) {
    if (!e.target.closest('.autocomplete-wrapper')) {
        document.querySelectorAll('.suggestions').forEach(s => s.classList.remove('active'));
    }
});

// Log when script is loaded
console.log('Stock Management System script loaded successfully');