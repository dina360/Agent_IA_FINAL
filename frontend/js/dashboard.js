/**
 * AGID - Dashboard FINAL avec filtres alertes PARFAITS
 */

const CONFIG = {
    API_URL: 'http://localhost:5000',
    UPDATE_INTERVAL: 15000,
    MAP_CENTER: [48.8566, 2.3522],
    MAP_ZOOM: 12,
    IMAGES_PATH: './images/'
};

const WASTE_TYPE_IMAGES = {
    'Menager': { image: 'Menage.jpeg', category: 'Déchets simples', categoryCode: 'simple', color: '#757575', icon: '🗑️' },
    'Organique': { image: 'Organique.png', category: 'Déchets simples', categoryCode: 'simple', color: '#8BC34A', icon: '🌱' },
    'Compost': { image: 'simple.jpeg', category: 'Déchets simples', categoryCode: 'simple', color: '#8BC34A', icon: '♻️' },
    'Recyclable': { image: 'Recyclable.jpg', category: 'Déchets monomatériaux', categoryCode: 'mono', color: '#2196F3', icon: '♻️' },
    'Verre': { image: 'Verre.jpg', category: 'Déchets monomatériaux', categoryCode: 'mono', color: '#00BCD4', icon: '🍾' },
    'Papier': { image: 'papier.jpeg', category: 'Déchets monomatériaux', categoryCode: 'mono', color: '#FFB300', icon: '📄' },
    'Metal': { image: 'mono.png', category: 'Déchets monomatériaux', categoryCode: 'mono', color: '#607D8B', icon: '🔩' },
    'Plastique': { image: 'Plastique.jpg', category: 'Déchets multimatériaux', categoryCode: 'multi', color: '#FF9800', icon: '🛢️' },
    'Carton': { image: 'multi.png', category: 'Déchets multimatériaux', categoryCode: 'multi', color: '#FF7043', icon: '📦' },
    'Non-recyclable': { image: 'Non-recyclable.jpg', category: 'Déchets complexes', categoryCode: 'complexe', color: '#F44336', icon: '⛔' },
    'Composite': { image: 'composites.jpeg', category: 'Déchets composites', categoryCode: 'composite', color: '#9C27B0', icon: '🔀' }
};

let map = null;
let markersLayer = null;
let currentData = null;
let socket = null;
let isDarkTheme = false;
let currentAlertFilter = 'all';
let currentFillFilter = 'all';
let currentWasteTypeFilter = '';
let charts = { distribution: null, trend: null, environment: null };
let binMarkers = {};

// ============================================
// INITIALISATION
// ============================================
document.addEventListener('DOMContentLoaded', () => {
    console.log('🚀 AGID - Initialisation FINALE...');
    
    initTheme();
    initDateTime();
    initMap();
    initCharts();
    initEventListeners();
    loadInitialData();
    connectWebSocket();
});

// ============================================
// THÈME
// ============================================
function initTheme() {
    try {
        const saved = localStorage.getItem('agid-theme') || 'light';
        isDarkTheme = saved === 'dark';
        if (isDarkTheme) {
            document.body.classList.add('dark-theme');
            updateThemeIcon();
        }
    } catch (e) {
        console.warn('⚠️ localStorage non disponible');
    }
}

function toggleTheme() {
    isDarkTheme = !isDarkTheme;
    if (isDarkTheme) {
        document.body.classList.add('dark-theme');
        try { localStorage.setItem('agid-theme', 'dark'); } catch (e) {}
    } else {
        document.body.classList.remove('dark-theme');
        try { localStorage.setItem('agid-theme', 'light'); } catch (e) {}
    }
    updateThemeIcon();
    updateMapStyle();
    updateChartsTheme();
}

function updateThemeIcon() {
    const btn = document.getElementById('themeToggle');
    if (!btn) return;
    const icon = btn.querySelector('i');
    if (icon) {
        icon.className = isDarkTheme ? 'fas fa-sun' : 'fas fa-moon';
    }
}

function updateMapStyle() {
    if (!map) return;
    map.eachLayer(layer => {
        if (layer instanceof L.TileLayer) {
            map.removeLayer(layer);
        }
    });
    
    const tileUrl = isDarkTheme 
        ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
        : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
    
    L.tileLayer(tileUrl, { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
    
    if (currentData && currentData.bins) {
        applyMapFilters();
    }
}

function updateChartsTheme() {
    const textColor = isDarkTheme ? '#8B949E' : '#607D8B';
    const gridColor = isDarkTheme ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.05)';
    
    Object.values(charts).forEach(chart => {
        if (chart && chart.options) {
            if (chart.options.scales) {
                if (chart.options.scales.y) {
                    chart.options.scales.y.ticks.color = textColor;
                    chart.options.scales.y.grid.color = gridColor;
                }
                if (chart.options.scales.x) {
                    chart.options.scales.x.ticks.color = textColor;
                    chart.options.scales.x.grid.color = gridColor;
                }
            }
            if (chart.options.plugins?.legend) {
                chart.options.plugins.legend.labels.color = textColor;
            }
            chart.update('none');
        }
    });
}

// ============================================
// DATE/HEURE
// ============================================
function initDateTime() {
    updateDateTime();
    setInterval(updateDateTime, 1000);
}

function updateDateTime() {
    const now = new Date();
    const formatted = now.toLocaleString('fr-FR', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
    });
    safeUpdate('datetime', formatted);
}

// ============================================
// CARTE
// ============================================
function initMap() {
    const mapEl = document.getElementById('map');
    if (!mapEl) return;
    
    try {
        map = L.map('map', {
            zoomControl: true,
            attributionControl: false
        }).setView(CONFIG.MAP_CENTER, CONFIG.MAP_ZOOM);
        
        const tileUrl = isDarkTheme 
            ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
            : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
        
        L.tileLayer(tileUrl, { maxZoom: 19 }).addTo(map);
        markersLayer = L.layerGroup().addTo(map);
        
        console.log('✅ Carte initialisée');
    } catch (error) {
        console.error('❌ Erreur carte:', error);
    }
}

function updateMap(bins) {
    if (!map || !markersLayer || !bins || bins.length === 0) return;
    
    console.log(`📍 Affichage ${bins.length} poubelles`);
    
    markersLayer.clearLayers();
    binMarkers = {};
    
    let bounds = [];
    
    bins.forEach(bin => {
        if (!bin.latitude || !bin.longitude) return;
        
        const lat = parseFloat(bin.latitude);
        const lon = parseFloat(bin.longitude);
        
        if (isNaN(lat) || isNaN(lon)) return;
        
        const fillLevel = bin.fill_level || 0;
        const wasteType = bin.waste_type || 'Menager';
        const wasteInfo = WASTE_TYPE_IMAGES[wasteType] || WASTE_TYPE_IMAGES['Menager'];
        
        let markerColor = '#66BB6A';
        if (fillLevel >= 90) {
            markerColor = '#EF5350';
        } else if (fillLevel >= 70) {
            markerColor = '#FFA726';
        }
        
        const marker = L.circleMarker([lat, lon], {
            radius: 10,
            fillColor: markerColor,
            color: '#ffffff',
            weight: 3,
            opacity: 1,
            fillOpacity: 0.9
        });
        
        const popupContent = createBinPopup(bin, fillLevel, wasteType, wasteInfo, markerColor);
        
        marker.bindPopup(popupContent, {
            maxWidth: 280,
            className: 'custom-popup'
        });
        
        marker.addTo(markersLayer);
        binMarkers[bin.bin_id] = marker;
        bounds.push([lat, lon]);
    });
    
    if (bounds.length > 0) {
        map.fitBounds(bounds, { padding: [50, 50] });
    }
    
    console.log('✅ Carte mise à jour');
}

function createBinPopup(bin, fillLevel, wasteType, wasteInfo, markerColor) {
    const bgColor = isDarkTheme ? '#1a1f2e' : '#ffffff';
    const textColor = isDarkTheme ? '#e6edf3' : '#2C3E50';
    const secondaryColor = isDarkTheme ? '#8b949e' : '#607D8B';
    const borderColor = isDarkTheme ? '#30363d' : '#e0e0e0';
    
    return `
        <div style="font-family: 'Inter', sans-serif; min-width: 240px; background: ${bgColor}; color: ${textColor};">
            <div style="margin-bottom: 12px;">
                <strong style="font-size: 1.2rem; color: ${textColor}; display: flex; align-items: center; gap: 8px;">
                    ${wasteInfo.icon} ${bin.bin_id}
                </strong>
            </div>
            
            <div style="margin: 16px 0; text-align: center;">
                <div style="font-size: 3rem; font-weight: 700; color: ${markerColor}; line-height: 1; margin-bottom: 8px;">
                    ${fillLevel}%
                </div>
                <div style="width: 100%; height: 8px; background: ${borderColor}; border-radius: 4px; overflow: hidden; margin-top: 8px;">
                    <div style="width: ${fillLevel}%; height: 100%; background: ${markerColor}; transition: width 0.3s;"></div>
                </div>
            </div>
            
            <div style="font-size: 0.9rem; color: ${secondaryColor}; margin: 12px 0; border-top: 1px solid ${borderColor}; border-bottom: 1px solid ${borderColor}; padding: 12px 0;">
                <div style="margin: 6px 0; display: flex; justify-content: space-between;">
                    <span><strong>📍 Zone:</strong></span>
                    <span>${bin.zone_id || 'N/A'}</span>
                </div>
                <div style="margin: 6px 0; display: flex; justify-content: space-between;">
                    <span><strong>🔋 Batterie:</strong></span>
                    <span>${bin.battery || 100}%</span>
                </div>
                <div style="margin: 6px 0; display: flex; justify-content: space-between;">
                    <span><strong>🌡️ Température:</strong></span>
                    <span>${bin.temperature || 20}°C</span>
                </div>
            </div>
            
            <div style="background: linear-gradient(135deg, ${wasteInfo.color}15 0%, ${wasteInfo.color}08 100%); padding: 12px; border-radius: 8px; border: 1px solid ${borderColor}; margin-top: 12px;">
                <div style="font-weight: 600; margin-bottom: 10px; color: ${wasteInfo.color}; font-size: 0.95rem; display: flex; align-items: center; gap: 8px;">
                    ${wasteInfo.icon} Type de déchet
                </div>
                
                <div style="text-align: center; margin: 12px 0;">
                    <img src="${CONFIG.IMAGES_PATH}${wasteInfo.image}" alt="${wasteInfo.category}"
                         style="width: 100px; height: 100px; object-fit: cover; border-radius: 8px; border: 3px solid ${wasteInfo.color}; box-shadow: 0 2px 8px rgba(0,0,0,0.15);"
                         onerror="this.style.display='none'">
                </div>
                
                <div style="text-align: center;">
                    <div style="font-weight: 700; color: ${textColor}; margin-bottom: 4px; font-size: 0.95rem;">
                        ${wasteType}
                    </div>
                    <div style="font-size: 0.8rem; color: ${secondaryColor}; font-style: italic;">
                        ${wasteInfo.category}
                    </div>
                </div>
            </div>
        </div>
    `;
}

function zoomToBin(binId) {
    if (!map || !binMarkers[binId]) {
        console.warn(`⚠️ Marqueur ${binId} non trouvé`);
        return;
    }
    
    const marker = binMarkers[binId];
    const latLng = marker.getLatLng();
    
    map.setView(latLng, 16, { animate: true, duration: 1 });
    
    setTimeout(() => {
        marker.openPopup();
    }, 500);
    
    console.log(`📍 Zoom sur ${binId}`);
}

// ============================================
// ✅ FILTRAGE PARFAIT
// ============================================
function applyMapFilters() {
    if (!currentData || !currentData.bins) return;
    
    let filteredBins = currentData.bins;
    
    console.log(`🔍 Filtres actifs:`);
    console.log(`   - Remplissage: ${currentFillFilter}`);
    console.log(`   - Type déchet: ${currentWasteTypeFilter || 'Tous'}`);
    
    if (currentFillFilter === 'critical') {
        filteredBins = filteredBins.filter(b => (b.fill_level || 0) >= 90);
        console.log(`   → Critiques: ${filteredBins.length}`);
    } else if (currentFillFilter === 'warning') {
        filteredBins = filteredBins.filter(b => {
            const level = b.fill_level || 0;
            return level >= 70 && level < 90;
        });
        console.log(`   → Avertissements: ${filteredBins.length}`);
    }
    
    if (currentWasteTypeFilter) {
        filteredBins = filteredBins.filter(b => {
            const wasteType = b.waste_type || 'Menager';
            const wasteInfo = WASTE_TYPE_IMAGES[wasteType] || WASTE_TYPE_IMAGES['Menager'];
            return wasteInfo.categoryCode === currentWasteTypeFilter;
        });
        console.log(`   → Type ${currentWasteTypeFilter}: ${filteredBins.length}`);
    }
    
    console.log(`🗺️ Résultat: ${filteredBins.length}/${currentData.bins.length} poubelles`);
    
    updateMap(filteredBins);
}

// ============================================
// GRAPHIQUES
// ============================================
function initCharts() {
    const textColor = isDarkTheme ? '#8B949E' : '#607D8B';
    const gridColor = isDarkTheme ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.05)';
    
    const distCtx = document.getElementById('distributionChart');
    if (distCtx) {
        charts.distribution = new Chart(distCtx, {
            type: 'bar',
            data: {
                labels: ['0-30%', '30-50%', '50-70%', '70-90%', '90-100%'],
                datasets: [{
                    label: 'Nombre de poubelles',
                    data: [0, 0, 0, 0, 0],
                    backgroundColor: [
                        'rgba(102, 187, 106, 0.8)',
                        'rgba(129, 199, 132, 0.8)',
                        'rgba(255, 167, 38, 0.8)',
                        'rgba(255, 152, 0, 0.8)',
                        'rgba(239, 83, 80, 0.8)'
                    ],
                    borderRadius: 8
                }]
            },
            options: getChartOptions('bar', textColor, gridColor)
        });
    }
    
    const trendCtx = document.getElementById('trendChart');
    if (trendCtx) {
        charts.trend = new Chart(trendCtx, {
            type: 'line',
            data: {
                labels: [],
                datasets: [{
                    label: 'Niveau moyen',
                    data: [],
                    borderColor: 'rgb(76, 175, 80)',
                    backgroundColor: 'rgba(76, 175, 80, 0.1)',
                    fill: true,
                    tension: 0.4,
                    borderWidth: 3
                }]
            },
            options: getChartOptions('line', textColor, gridColor)
        });
    }
    
    const envCtx = document.getElementById('environmentChart');
    if (envCtx) {
        charts.environment = new Chart(envCtx, {
            type: 'doughnut',
            data: {
                labels: ['Électrique', 'Diesel', 'Hybride'],
                datasets: [{
                    data: [45, 35, 20],
                    backgroundColor: [
                        'rgba(76, 175, 80, 0.8)',
                        'rgba(239, 83, 80, 0.8)',
                        'rgba(255, 167, 38, 0.8)'
                    ],
                    borderWidth: 0
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        display: true,
                        position: 'bottom',
                        labels: {
                            color: textColor,
                            font: { size: 12, family: 'Inter' },
                            padding: 10
                        }
                    }
                }
            }
        });
    }
    
    console.log('✅ Graphiques initialisés');
}

function getChartOptions(type, textColor, gridColor) {
    const opts = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
            y: {
                beginAtZero: true,
                grid: { color: gridColor, drawBorder: false },
                ticks: { color: textColor, font: { size: 11, family: 'Inter' } }
            },
            x: {
                grid: { color: gridColor, drawBorder: false },
                ticks: { color: textColor, font: { size: 11, family: 'Inter' } }
            }
        }
    };
    
    if (type === 'line') {
        opts.scales.y.max = 100;
    }
    
    return opts;
}

function updateCharts(data) {
    if (!data) return;
    
    if (charts.distribution && data.distribution) {
        const dist = data.distribution;
        charts.distribution.data.datasets[0].data = [
            dist['0-30'] || 0,
            dist['30-50'] || 0,
            dist['50-70'] || 0,
            dist['70-90'] || 0,
            dist['90-100'] || 0
        ];
        charts.distribution.update('none');
    }
    
    if (charts.trend && data.trend) {
        charts.trend.data.labels = data.trend.labels || [];
        charts.trend.data.datasets[0].data = data.trend.values || [];
        charts.trend.update('none');
    }
}

// ============================================
// CHARGEMENT DONNÉES
// ============================================
async function loadInitialData() {
    try {
        console.log('📡 Chargement données...');
        
        const response = await fetch(`${CONFIG.API_URL}/api/dashboard`, {
            method: 'GET',
            headers: { 'Content-Type': 'application/json' }
        });
        
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }
        
        const data = await response.json();
        console.log('📊 Données reçues');
        
        updateDashboard(data);
    } catch (error) {
        console.error('❌ Erreur:', error.message);
    }
}

function updateDashboard(data) {
    if (!data) return;
    
    console.log('🔄 Mise à jour dashboard');
    currentData = data;
    
    updateKPIs(data);
    updateAlerts(data);
    applyMapFilters();
    updateCharts(data);
    updateAIAnalysis(data);
    updateStats(data);
}

function updateKPIs(data) {
    const kpi = data.kpi || {};
    
    safeUpdate('totalBins', kpi.total_bins || 0);
    safeUpdate('criticalBins', kpi.critical_bins || 0);
    safeUpdate('trucksActive', data.trucks?.in_service || 0);
    safeUpdate('co2Saved', `${Math.round(data.co2?.daily || 0)} kg`);
    
    const badge = document.getElementById('alertsBadge');
    if (badge) {
        badge.textContent = (data.alerts || []).length;
    }
}

// ============================================
// ✅ MISE À JOUR ALERTES AVEC FILTRE PARFAIT
// ============================================
function updateAlerts(data) {
    const alerts = data.alerts || [];
    const alertsList = document.getElementById('alertsList');
    
    if (!alertsList) return;
    
    console.log(`📢 ${alerts.length} alertes totales`);
    
    alertsList.innerHTML = '';
    
    if (alerts.length === 0) {
        alertsList.innerHTML = `
            <div class="no-alerts">
                <i class="fas fa-check-circle"></i>
                <div>Aucune alerte</div>
            </div>
        `;
        return;
    }
    
    // ✅ FILTRAGE CORRECT
    let filteredAlerts = alerts;
    
    if (currentAlertFilter === 'critical') {
        // Critiques: severity = 'critical' OU 'error'
        filteredAlerts = alerts.filter(a => {
            const severity = (a.severity || '').toLowerCase();
            return severity === 'critical' || severity === 'error';
        });
        console.log(`🔴 Filtré: ${filteredAlerts.length} alertes critiques`);
    } else if (currentAlertFilter === 'warning') {
        // Avertissements: severity = 'warning'
        filteredAlerts = alerts.filter(a => {
            const severity = (a.severity || '').toLowerCase();
            return severity === 'warning';
        });
        console.log(`🟠 Filtré: ${filteredAlerts.length} avertissements`);
    } else {
        console.log(`📋 Affichage: ${filteredAlerts.length} alertes (toutes)`);
    }
    
    if (filteredAlerts.length === 0) {
        alertsList.innerHTML = `
            <div class="no-alerts">
                <i class="fas fa-filter"></i>
                <div>Aucune alerte dans cette catégorie</div>
            </div>
        `;
        return;
    }
    
    filteredAlerts.forEach(alert => {
        const alertDiv = createAlertElement(alert);
        alertsList.appendChild(alertDiv);
    });
}

function createAlertElement(alert) {
    const div = document.createElement('div');
    const severity = (alert.severity || 'warning').toLowerCase();
    const isCritical = severity === 'critical' || severity === 'error';
    
    div.className = `alert-item ${isCritical ? 'alert-critical' : 'alert-warning'}`;
    div.setAttribute('data-bin-id', alert.bin_id);
    
    const tag = isCritical ? 
        '<span class="alert-tag tag-critical">URGENT</span>' :
        '<span class="alert-tag tag-warning">ATTENTION</span>';
    
    const fillLevel = alert.fill_level || 95;
    
    div.innerHTML = `
        ${tag}
        <div class="alert-bin">Poubelle #${alert.bin_id}</div>
        <div class="alert-location">📍 ${alert.zone || 'Zone inconnue'}</div>
        <div class="alert-fill">
            ${fillLevel}%
            <i class="fas fa-arrow-up"></i>
        </div>
    `;
    
    div.addEventListener('click', () => {
        zoomToBin(alert.bin_id);
        div.style.background = 'var(--primary)';
        div.style.color = 'white';
        setTimeout(() => { 
            div.style.background = ''; 
            div.style.color = '';
        }, 2000);
    });
    
    div.style.cursor = 'pointer';
    
    return div;
}

function updateAIAnalysis(data) {
    const ai = data.ai_analysis || {};
    const aiContent = document.getElementById('aiContent');
    
    if (!aiContent) return;
    
    const confidence = ai.confidence || 0;
    const situation = ai.situation || 'Analyse en cours...';
    const actions = ai.priority_actions || [];
    const recommendations = ai.recommendations || [];
    const impact = ai.impact || {};
    
    aiContent.innerHTML = `
        <div class="ai-header-section">
            <h3 style="font-size: clamp(1rem, 1.2vw, 1.1rem); margin-bottom: 1rem; color: var(--primary);">
                🧠 Analyse Intelligente
            </h3>
            <div style="background: var(--bg-panel); padding: 0.5rem 1rem; border-radius: 8px; margin-bottom: 1rem; border: 1px solid var(--border);">
                <strong>Confiance:</strong> <span style="color: var(--success); font-weight: 700;">${confidence}%</span>
            </div>
        </div>
        
        <div class="ai-section">
            <div class="ai-section-title">📊 Situation actuelle:</div>
            <div class="ai-section-content">${situation}</div>
        </div>
        
        ${actions.length > 0 ? `
        <div class="ai-section">
            <div class="ai-section-title">⚡ Actions Prioritaires:</div>
            <div class="ai-actions-list">
                ${actions.map(action => `
                    <div class="ai-action-item">
                        <div class="action-icon">⚠️</div>
                        <div class="action-content">
                            <div class="action-title">${action.action || 'Action'}</div>
                            <div class="action-details">${action.details || action.zone || ''}</div>
                            <div class="action-deadline">⏱️ ${action.deadline || 'N/A'}</div>
                        </div>
                    </div>
                `).join('')}
            </div>
        </div>
        ` : ''}
        
        ${recommendations.length > 0 ? `
        <div class="ai-section">
            <div class="ai-section-title">💡 Recommandations:</div>
            <div class="ai-recommendations-list">
                ${recommendations.map(rec => `
                    <div class="ai-rec-item">
                        <div class="rec-icon">✓</div>
                        <div class="rec-content">
                            <div class="rec-action">${rec.action || ''}</div>
                            <div class="rec-impact">${rec.impact || ''}</div>
                        </div>
                    </div>
                `).join('')}
            </div>
        </div>
        ` : ''}
        
        ${impact && Object.keys(impact).length > 0 ? `
        <div class="ai-section ai-impact-section">
            <div class="ai-section-title">📈 Impact estimé:</div>
            <div class="impact-grid">
                <div class="impact-item">
                    <div class="impact-icon">💰</div>
                    <div class="impact-value">${impact.economies || 0}€</div>
                    <div class="impact-label">Économies</div>
                </div>
                <div class="impact-item">
                    <div class="impact-icon">🌱</div>
                    <div class="impact-value">-${impact.co2_reduc || 0}kg</div>
                    <div class="impact-label">CO₂</div>
                </div>
                <div class="impact-item">
                    <div class="impact-icon">⏱️</div>
                    <div class="impact-value">${impact.delai || 'N/A'}</div>
                    <div class="impact-label">Délai</div>
                </div>
            </div>
        </div>
        ` : ''}
    `;
}

function updateStats(data) {
    const stats = data.stats || {};
    
    safeUpdate('optimalRate', (stats.optimal_rate || 0).toFixed(1) + '%');
    safeUpdate('greenFleet', (stats.green_fleet || 0).toFixed(0) + '%');
    safeUpdate('sensorAvailability', (stats.sensor_availability || 0).toFixed(1) + '%');
    safeUpdate('costSavings', '€' + ((stats.cost_savings || 0).toFixed(0)));
}

function safeUpdate(id, value) {
    const el = document.getElementById(id);
    if (el) {
        el.textContent = value;
    }
}

// ============================================
// WEBSOCKET
// ============================================
function connectWebSocket() {
    try {
        if (typeof io === 'undefined') {
            console.warn('⚠️ Socket.IO non disponible');
            return;
        }
        
        console.log('🔌 Connexion WebSocket...');
        
        socket = io(CONFIG.API_URL, {
            transports: ['websocket', 'polling'],
            reconnection: true,
            reconnectionDelay: 3000
        });
        
        socket.on('connect', () => {
            console.log('✅ WebSocket connecté');
        });
        
        socket.on('disconnect', () => {
            console.log('⚠️ WebSocket déconnecté');
        });
        
        socket.on('dashboard_update', (data) => {
            console.log('📊 Mise à jour WebSocket');
            updateDashboard(data);
        });
        
    } catch (error) {
        console.error('❌ Erreur WebSocket:', error);
    }
}

// ============================================
// ✅ ÉVÉNEMENTS AVEC FILTRES CORRIGÉS
// ============================================
function initEventListeners() {
    const themeBtn = document.getElementById('themeToggle');
    if (themeBtn) {
        themeBtn.addEventListener('click', toggleTheme);
    }
    
    // ✅ FILTRES ALERTES CORRIGÉS
    const filterBtns = document.querySelectorAll('.tab-btn');
    filterBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            // Désactiver tous
            filterBtns.forEach(b => b.classList.remove('active'));
            // Activer celui cliqué
            btn.classList.add('active');
            
            // Récupérer filtre
            const filter = btn.getAttribute('data-filter');
            currentAlertFilter = filter;
            
            console.log(`🔍 Filtre alertes: ${filter}`);
            
            // Appliquer
            if (currentData) {
                updateAlerts(currentData);
            }
        });
    });
    
    // FILTRES CARTE
    const btnAll = document.getElementById('btnAll');
    const btnCritical = document.getElementById('btnCritical');
    const btnWarning = document.getElementById('btnWarning');
    
    if (btnAll) {
        btnAll.addEventListener('click', () => {
            setActiveFillFilter([btnAll, btnCritical, btnWarning], btnAll);
            currentFillFilter = 'all';
            applyMapFilters();
        });
    }
    
    if (btnCritical) {
        btnCritical.addEventListener('click', () => {
            setActiveFillFilter([btnAll, btnCritical, btnWarning], btnCritical);
            currentFillFilter = 'critical';
            applyMapFilters();
        });
    }
    
    if (btnWarning) {
        btnWarning.addEventListener('click', () => {
            setActiveFillFilter([btnAll, btnCritical, btnWarning], btnWarning);
            currentFillFilter = 'warning';
            applyMapFilters();
        });
    }
    
    const wasteTypeSelect = document.getElementById('wasteTypeFilter');
    if (wasteTypeSelect) {
        wasteTypeSelect.addEventListener('change', (e) => {
            currentWasteTypeFilter = e.target.value;
            console.log(`🎯 Filtre type: ${currentWasteTypeFilter || 'Tous'}`);
            applyMapFilters();
        });
    }
    
    const resetBtn = document.getElementById('resetFilters');
    if (resetBtn) {
        resetBtn.addEventListener('click', () => {
            currentFillFilter = 'all';
            if (btnAll) {
                setActiveFillFilter([btnAll, btnCritical, btnWarning], btnAll);
            }
            
            currentWasteTypeFilter = '';
            if (wasteTypeSelect) {
                wasteTypeSelect.value = '';
            }
            
            applyMapFilters();
            console.log('🔄 Filtres réinitialisés');
        });
    }
}

function setActiveFillFilter(buttons, activeBtn) {
    buttons.forEach(btn => {
        if (btn) btn.classList.remove('active');
    });
    if (activeBtn) activeBtn.classList.add('active');
}

window.updateDashboard = updateDashboard;
window.loadInitialData = loadInitialData;
window.toggleTheme = toggleTheme;
window.zoomToBin = zoomToBin;

console.log('✅ Dashboard FINAL chargé');