/**
 * AGID - Carte Interactive
 * Gestion de la carte, marqueurs, popups, interactions
 */

const CONFIG = {
    API_URL: 'http://localhost:5000',
    MAP_CENTER: [48.8566, 2.3522],
    MAP_ZOOM: 12,
    IMAGES_PATH: './images/',
    AUTO_REFRESH_INTERVAL: 15000
};

// État global
let map = null;
let markersLayer = null;
let clusterGroup = null;
let heatmapLayer = null;
let currentData = null;
let wsManager = null;
let isDarkTheme = false;
let autoRefreshInterval = null;
let isClustering = false;
let isHeatmap = false;
let filters = {
    state: 'all',
    zone: '',
    wasteType: '',
    anomaliesOnly: false
};
let binMarkers = {};

// Mapping types déchets
const WASTE_TYPE_MAPPING = {
    'Organique': { image: 'simple.jpeg', icon: '🌱', color: '#8BC34A' },
    'Recyclable': { image: 'mono.png', icon: '♻️', color: '#2196F3' },
    'Non-recyclable': { image: 'complexes.jpeg', icon: '⛔', color: '#F44336' },
    'Verre': { image: 'mono.png', icon: '🍾', color: '#00BCD4' },
    'Plastique': { image: 'multi.png', icon: '🛢️', color: '#FF9800' },
    'Composite': { image: 'composites.jpeg', icon: '🔀', color: '#9C27B0' },
    'Menager': { image: 'simple.jpeg', icon: '🗑️', color: '#757575' }
};

// ============================================
// INITIALISATION
// ============================================
document.addEventListener('DOMContentLoaded', () => {
    console.log('🚀 AGID Carte - Initialisation...');
    
    initTheme();
    initDateTime();
    initMap();
    initEventListeners();
    initWebSocket();
    loadInitialData();
    startAutoRefresh();
});

// ============================================
// THÈME
// ============================================
function initTheme() {
    try {
        const saved = localStorage.getItem('agid-theme') || 'dark';
        isDarkTheme = saved === 'dark';
        if (!isDarkTheme) {
            document.body.classList.add('light-theme');
        }
    } catch (e) {}
}

function toggleTheme() {
    isDarkTheme = !isDarkTheme;
    document.body.classList.toggle('light-theme');
    
    try {
        localStorage.setItem('agid-theme', isDarkTheme ? 'dark' : 'light');
    } catch (e) {}
    
    const icon = document.querySelector('#themeToggle i');
    if (icon) {
        icon.className = isDarkTheme ? 'fas fa-sun' : 'fas fa-moon';
    }
    
    if (map) {
        updateMapTiles();
    }
}

function updateMapTiles() {
    map.eachLayer(layer => {
        if (layer instanceof L.TileLayer) {
            map.removeLayer(layer);
        }
    });
    
    const tileUrl = isDarkTheme 
        ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
        : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
    
    L.tileLayer(tileUrl, { maxZoom: 19 }).addTo(map);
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
    const el = document.getElementById('datetime');
    if (el) el.textContent = formatted;
}

// ============================================
// CARTE LEAFLET
// ============================================
function initMap() {
    const mapEl = document.getElementById('map');
    if (!mapEl) return;
    
    try {
        map = L.map('map', {
            zoomControl: true,
            attributionControl: false
        }).setView(CONFIG.MAP_CENTER, CONFIG.MAP_ZOOM);
        
        updateMapTiles();
        
        markersLayer = L.layerGroup().addTo(map);
        clusterGroup = L.markerClusterGroup({
            maxClusterRadius: 50,
            spiderfyOnMaxZoom: true,
            showCoverageOnHover: false,
            zoomToBoundsOnClick: true
        });
        
        console.log('✅ Carte initialisée');
    } catch (error) {
        console.error('❌ Erreur carte:', error);
    }
}

function updateMap(bins) {
    if (!map || !bins || bins.length === 0) return;
    
    console.log(`📍 Affichage ${bins.length} poubelles`);
    
    // Nettoyer
    if (markersLayer) markersLayer.clearLayers();
    if (clusterGroup) clusterGroup.clearLayers();
    binMarkers = {};
    
    let bounds = [];
    let heatmapData = [];
    
    bins.forEach(bin => {
        if (!bin.latitude || !bin.longitude) return;
        
        const lat = parseFloat(bin.latitude);
        const lon = parseFloat(bin.longitude);
        
        if (isNaN(lat) || isNaN(lon)) return;
        
        const fillLevel = bin.fill_level || 0;
        const marker = createBinMarker(bin, lat, lon, fillLevel);
        
        binMarkers[bin.bin_id] = marker;
        bounds.push([lat, lon]);
        
        // Données heatmap
        heatmapData.push([lat, lon, fillLevel / 100]);
        
        // Ajouter au layer approprié
        if (isClustering) {
            clusterGroup.addLayer(marker);
        } else {
            marker.addTo(markersLayer);
        }
    });
    
    // Activer clustering si nécessaire
    if (isClustering && !map.hasLayer(clusterGroup)) {
        map.addLayer(clusterGroup);
    }
    
    // Mettre à jour heatmap
    updateHeatmap(heatmapData);
    
    // Ajuster vue
    if (bounds.length > 0 && !map._initialFitDone) {
        map.fitBounds(bounds, { padding: [50, 50] });
        map._initialFitDone = true;
    }
}

function createBinMarker(bin, lat, lon, fillLevel) {
    const markerColor = getBinColor(fillLevel, bin.status);
    const wasteType = bin.waste_type || 'Menager';
    const wasteInfo = WASTE_TYPE_MAPPING[wasteType] || WASTE_TYPE_MAPPING['Menager'];
    
    const marker = L.circleMarker([lat, lon], {
        radius: 10,
        fillColor: markerColor,
        color: '#ffffff',
        weight: bin.is_selected ? 4 : 2,
        opacity: 1,
        fillOpacity: 0.9
    });
    
    const popupContent = createBinPopup(bin, fillLevel, wasteType, wasteInfo, markerColor);
    marker.bindPopup(popupContent, { maxWidth: 350 });
    
    marker.on('click', () => {
        showBinDetails(bin);
    });
    
    marker.on('popupopen', () => {
        attachPopupEvents(bin);
    });
    
    return marker;
}

function getBinColor(fillLevel, status) {
    if (status && status.toLowerCase().includes('damaged')) return '#424242';
    if (status && status.toLowerCase().includes('maintenance')) return '#757575';
    
    if (fillLevel >= 90) return '#f44336';
    if (fillLevel >= 70) return '#FF9800';
    if (fillLevel >= 50) return '#2196F3';
    return '#4CAF50';
}

function createBinPopup(bin, fillLevel, wasteType, wasteInfo, markerColor) {
    const bgColor = isDarkTheme ? '#1a1f2e' : '#ffffff';
    const textColor = isDarkTheme ? '#e6edf3' : '#2C3E50';
    const secondaryColor = isDarkTheme ? '#8b949e' : '#607D8B';
    const borderColor = isDarkTheme ? '#30363d' : '#e0e0e0';
    
    // Calcul time_to_full (estimation simple)
    const timeToFull = estimateTimeToFull(fillLevel, bin.bin_id);
    
    return `
        <div style="font-family: 'Inter', sans-serif; min-width: 280px; background: ${bgColor}; color: ${textColor};">
            <!-- En-tête -->
            <div style="margin-bottom: 12px;">
                <strong style="font-size: 1.2rem; display: flex; align-items: center; gap: 8px;">
                    ${wasteInfo.icon} ${bin.bin_id}
                </strong>
                <div style="font-size: 0.8rem; color: ${secondaryColor}; margin-top: 4px;">
                    📍 ${bin.zone_id || 'N/A'}
                </div>
            </div>
            
            <!-- Niveau -->
            <div style="margin: 16px 0; text-align: center;">
                <div style="font-size: 3rem; font-weight: 700; color: ${markerColor}; line-height: 1;">
                    ${fillLevel}%
                </div>
                <div style="width: 100%; height: 10px; background: ${borderColor}; border-radius: 5px; overflow: hidden; margin-top: 8px;">
                    <div style="width: ${fillLevel}%; height: 100%; background: ${markerColor}; transition: width 0.3s;"></div>
                </div>
            </div>
            
            <!-- Prédiction -->
            <div style="background: linear-gradient(135deg, rgba(76,175,80,0.1) 0%, rgba(33,150,243,0.1) 100%); padding: 12px; border-radius: 8px; margin: 12px 0; border: 1px solid ${borderColor};">
                <div style="font-size: 0.85rem; font-weight: 600; color: ${textColor}; margin-bottom: 6px;">
                    🤖 Prédiction IA
                </div>
                <div style="font-size: 0.8rem; color: ${secondaryColor};">
                    Plein dans: <strong style="color: ${markerColor};">${timeToFull}</strong>
                </div>
            </div>
            
            <!-- Infos -->
            <div style="font-size: 0.85rem; color: ${secondaryColor}; margin: 12px 0; border-top: 1px solid ${borderColor}; padding-top: 12px;">
                <div style="margin: 6px 0; display: flex; justify-content: space-between;">
                    <span>🔋 Batterie:</span>
                    <span style="color: ${textColor};">${bin.battery || 100}%</span>
                </div>
                <div style="margin: 6px 0; display: flex; justify-content: space-between;">
                    <span>🌡️ Température:</span>
                    <span style="color: ${textColor};">${bin.temperature || 20}°C</span>
                </div>
                <div style="margin: 6px 0; display: flex; justify-content: space-between;">
                    <span>⚖️ Poids estimé:</span>
                    <span style="color: ${textColor};">${Math.round((bin.weight_kg || fillLevel * 5))} kg</span>
                </div>
            </div>
            
            <!-- Type de déchet -->
            <div style="background: linear-gradient(135deg, ${wasteInfo.color}15 0%, ${wasteInfo.color}08 100%); padding: 12px; border-radius: 8px; border: 1px solid ${borderColor}; margin-top: 12px;">
                <div style="font-weight: 600; margin-bottom: 10px; color: ${wasteInfo.color}; font-size: 0.9rem;">
                    ${wasteInfo.icon} Type de déchet
                </div>
                <div style="text-align: center; margin: 12px 0;">
                    <img src="${CONFIG.IMAGES_PATH}${wasteInfo.image}" alt="${wasteType}"
                         style="width: 120px; height: 120px; object-fit: cover; border-radius: 8px; border: 3px solid ${wasteInfo.color};"
                         onerror="this.style.display='none'">
                </div>
                <div style="text-align: center;">
                    <div style="font-weight: 700; color: ${textColor};">${wasteType}</div>
                </div>
            </div>
            
            <!-- Actions -->
            <div style="margin-top: 16px; display: flex; gap: 8px;">
                <button class="popup-btn-details" data-bin-id="${bin.bin_id}" 
                        style="flex: 1; padding: 10px; background: ${markerColor}; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; font-size: 0.85rem;">
                    <i class="fas fa-info-circle"></i> Détails
                </button>
                <button class="popup-btn-select" data-bin-id="${bin.bin_id}"
                        style="flex: 1; padding: 10px; background: #2196F3; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; font-size: 0.85rem;">
                    <i class="fas fa-plus"></i> Ajouter
                </button>
            </div>
        </div>
    `;
}

function attachPopupEvents(bin) {
    setTimeout(() => {
        const detailsBtn = document.querySelector('.popup-btn-details');
        const selectBtn = document.querySelector('.popup-btn-select');
        
        if (detailsBtn) {
            detailsBtn.onclick = () => {
                showBinDetails(bin);
                map.closePopup();
            };
        }
        
        if (selectBtn) {
            selectBtn.onclick = () => {
                window.mapOptimizer.toggleBinSelection(bin);
                map.closePopup();
            };
        }
    }, 100);
}

function estimateTimeToFull(currentLevel, binId) {
    // Prédiction simple basée sur le taux de remplissage
    if (currentLevel >= 95) return '< 1 heure';
    if (currentLevel >= 90) return '2-4 heures';
    if (currentLevel >= 80) return '6-12 heures';
    if (currentLevel >= 70) return '1-2 jours';
    if (currentLevel >= 50) return '3-5 jours';
    return '> 1 semaine';
}

function showBinDetails(bin) {
    const sidebar = document.getElementById('sidebarRight');
    const content = document.getElementById('binDetailsContent');
    
    if (!sidebar || !content) return;
    
    sidebar.classList.add('active');
    
    const wasteInfo = WASTE_TYPE_MAPPING[bin.waste_type || 'Menager'] || WASTE_TYPE_MAPPING['Menager'];
    const fillLevel = bin.fill_level || 0;
    const markerColor = getBinColor(fillLevel, bin.status);
    
    content.innerHTML = `
        <div class="bin-details-card">
            <div class="bin-details-header">
                <h2>${wasteInfo.icon} ${bin.bin_id}</h2>
                <span class="bin-status" style="background: ${markerColor};">${fillLevel}%</span>
            </div>
            
            <div class="bin-details-image">
                <img src="${CONFIG.IMAGES_PATH}${wasteInfo.image}" alt="${bin.waste_type}"
                     style="width: 100%; border-radius: 12px;"
                     onerror="this.style.display='none'">
            </div>
            
            <div class="bin-details-info">
                <h3>Informations</h3>
                <div class="info-grid">
                    <div class="info-item">
                        <i class="fas fa-map-marker-alt"></i>
                        <div>
                            <div class="info-label">Zone</div>
                            <div class="info-value">${bin.zone_id || 'N/A'}</div>
                        </div>
                    </div>
                    <div class="info-item">
                        <i class="fas fa-recycle"></i>
                        <div>
                            <div class="info-label">Type</div>
                            <div class="info-value">${bin.waste_type || 'Menager'}</div>
                        </div>
                    </div>
                    <div class="info-item">
                        <i class="fas fa-battery-half"></i>
                        <div>
                            <div class="info-label">Batterie</div>
                            <div class="info-value">${bin.battery || 100}%</div>
                        </div>
                    </div>
                    <div class="info-item">
                        <i class="fas fa-thermometer-half"></i>
                        <div>
                            <div class="info-label">Température</div>
                            <div class="info-value">${bin.temperature || 20}°C</div>
                        </div>
                    </div>
                </div>
            </div>
            
            <div class="bin-details-chart">
                <h3>Historique 7 jours</h3>
                <canvas id="binHistoryChart"></canvas>
            </div>
            
            <div class="bin-details-prediction">
                <h3>🤖 Prédiction IA</h3>
                <div class="prediction-content">
                    <div class="prediction-item">
                        <span>Plein dans:</span>
                        <strong>${estimateTimeToFull(fillLevel, bin.bin_id)}</strong>
                    </div>
                    <div class="prediction-item">
                        <span>Prochaine collecte recommandée:</span>
                        <strong>${getRecommendedCollectionTime(fillLevel)}</strong>
                    </div>
                </div>
            </div>
            
            <div class="bin-details-actions">
                <button class="btn-primary" onclick="window.mapOptimizer.toggleBinSelection({bin_id: '${bin.bin_id}'})">
                    <i class="fas fa-plus"></i> Ajouter à la collecte
                </button>
            </div>
        </div>
    `;
    
    // Créer graphique historique
    setTimeout(() => createHistoryChart(bin), 100);
}

function createHistoryChart(bin) {
    const ctx = document.getElementById('binHistoryChart');
    if (!ctx) return;
    
    // Données simulées pour l'historique
    const labels = ['J-7', 'J-6', 'J-5', 'J-4', 'J-3', 'J-2', 'Aujourd\'hui'];
    const data = generateHistoryData(bin.fill_level || 0);
    
    new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: 'Niveau de remplissage',
                data: data,
                borderColor: '#4CAF50',
                backgroundColor: 'rgba(76,175,80,0.1)',
                tension: 0.4,
                fill: true
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    max: 100,
                    ticks: { callback: v => v + '%' }
                }
            }
        }
    });
}

function generateHistoryData(currentLevel) {
    // Générer historique réaliste
    const data = [];
    let level = Math.max(0, currentLevel - 35);
    
    for (let i = 0; i < 7; i++) {
        data.push(level);
        level += Math.random() * 8 + 2; // Augmentation progressive
    }
    
    data[6] = currentLevel; // Aujourd'hui
    return data;
}

function getRecommendedCollectionTime(fillLevel) {
    if (fillLevel >= 90) return 'Immédiat';
    if (fillLevel >= 80) return 'Sous 6 heures';
    if (fillLevel >= 70) return 'Sous 24 heures';
    if (fillLevel >= 50) return 'Sous 48 heures';
    return 'Pas urgent';
}

function updateHeatmap(data) {
    if (heatmapLayer) {
        map.removeLayer(heatmapLayer);
        heatmapLayer = null;
    }
    
    if (isHeatmap && data.length > 0) {
        heatmapLayer = L.heatLayer(data, {
            radius: 25,
            blur: 15,
            maxZoom: 17,
            gradient: {
                0.0: '#4CAF50',
                0.5: '#FF9800',
                1.0: '#f44336'
            }
        }).addTo(map);
    }
}

// ============================================
// CHARGEMENT DONNÉES
// ============================================
async function loadInitialData() {
    try {
        console.log('📡 Chargement données...');
        const response = await fetch(`${CONFIG.API_URL}/api/dashboard`);
        
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        
        const data = await response.json();
        console.log('📊 Données reçues');
        updateDashboard(data);
    } catch (error) {
        console.error('❌ Erreur:', error);
    }
}

function updateDashboard(data) {
    if (!data) return;
    
    console.log('🔄 Mise à jour dashboard');
    currentData = data;
    
    updateStats(data);
    applyFilters();
    populateZoneFilter(data.bins);
}

function updateStats(data) {
    document.getElementById('totalBinsMap').textContent = data.kpi?.total_bins || 0;
    document.getElementById('criticalBinsMap').textContent = data.kpi?.critical_bins || 0;
}

function populateZoneFilter(bins) {
    if (!bins) return;
    
    const zones = [...new Set(bins.map(b => b.zone_id))].filter(Boolean);
    const select = document.getElementById('zoneFilter');
    
    if (!select) return;
    
    select.innerHTML = '<option value="">Toutes les zones</option>';
    zones.forEach(zone => {
        const option = document.createElement('option');
        option.value = zone;
        option.textContent = zone;
        select.appendChild(option);
    });
}

function applyFilters() {
    if (!currentData || !currentData.bins) return;
    
    let filtered = currentData.bins;
    
    // Filtre par état
    if (filters.state === 'critical') {
        filtered = filtered.filter(b => (b.fill_level || 0) >= 90);
    } else if (filters.state === 'warning') {
        filtered = filtered.filter(b => {
            const level = b.fill_level || 0;
            return level >= 70 && level < 90;
        });
    } else if (filters.state === 'normal') {
        filtered = filtered.filter(b => (b.fill_level || 0) < 70);
    }
    
    // Filtre par zone
    if (filters.zone) {
        filtered = filtered.filter(b => b.zone_id === filters.zone);
    }
    
    // Filtre par type
    if (filters.wasteType) {
        filtered = filtered.filter(b => b.waste_type === filters.wasteType);
    }
    
    // Filtre anomalies
    if (filters.anomaliesOnly) {
        filtered = filtered.filter(b => 
            (b.battery || 100) < 20 || 
            (b.temperature || 20) > 40 ||
            b.status?.toLowerCase().includes('damaged')
        );
    }
    
    console.log(`🗺️ Filtres appliqués: ${filtered.length}/${currentData.bins.length} poubelles`);
    updateMap(filtered);
}

// ============================================
// WEBSOCKET
// ============================================
function initWebSocket() {
    if (typeof WebSocketManager === 'undefined') {
        console.warn('⚠️ WebSocketManager non disponible');
        return;
    }
    
    wsManager = new WebSocketManager();
    
    wsManager.on('onConnect', () => {
        console.log('✅ WebSocket connecté');
        updateConnectionStatus(true);
    });
    
    wsManager.on('onDisconnect', () => {
        console.log('⚠️ WebSocket déconnecté');
        updateConnectionStatus(false);
    });
    
    wsManager.on('onUpdate', (data) => {
        console.log('📊 Mise à jour WebSocket');
        updateDashboard(data);
    });
    
    wsManager.connect();
}

function updateConnectionStatus(connected) {
    const status = document.getElementById('connectionStatus');
    if (!status) return;
    
    const icon = status.querySelector('i');
    const text = status.querySelector('span');
    
    if (connected) {
        icon.style.color = '#4CAF50';
        text.textContent = 'Connecté';
    } else {
        icon.style.color = '#f44336';
        text.textContent = 'Déconnecté';
    }
}

// ============================================
// AUTO-REFRESH
// ============================================
function startAutoRefresh() {
    if (autoRefreshInterval) {
        clearInterval(autoRefreshInterval);
    }
    
    autoRefreshInterval = setInterval(() => {
        loadInitialData();
    }, CONFIG.AUTO_REFRESH_INTERVAL);
}

function stopAutoRefresh() {
    if (autoRefreshInterval) {
        clearInterval(autoRefreshInterval);
        autoRefreshInterval = null;
    }
}

// ============================================
// ÉVÉNEMENTS
// ============================================
function initEventListeners() {
    // Thème
    const themeBtn = document.getElementById('themeToggle');
    if (themeBtn) themeBtn.onclick = toggleTheme;
    
    // Filtres état
    document.querySelectorAll('.filter-btn[data-filter]').forEach(btn => {
        btn.onclick = () => {
            document.querySelectorAll('.filter-btn[data-filter]').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            filters.state = btn.dataset.filter;
            applyFilters();
        };
    });
    
    // Filtre zone
    const zoneFilter = document.getElementById('zoneFilter');
    if (zoneFilter) {
        zoneFilter.onchange = (e) => {
            filters.zone = e.target.value;
            applyFilters();
        };
    }
    
    // Filtre type
    const wasteFilter = document.getElementById('wasteTypeFilter');
    if (wasteFilter) {
        wasteFilter.onchange = (e) => {
            filters.wasteType = e.target.value;
            applyFilters();
        };
    }
    
    // Filtre anomalies
    const anomaliesCheck = document.getElementById('showAnomaliesOnly');
    if (anomaliesCheck) {
        anomaliesCheck.onchange = (e) => {
            filters.anomaliesOnly = e.target.checked;
            applyFilters();
        };
    }
    
    // Reset filtres
    const resetBtn = document.getElementById('resetFilters');
    if (resetBtn) {
        resetBtn.onclick = () => {
            filters = { state: 'all', zone: '', wasteType: '', anomaliesOnly: false };
            document.querySelectorAll('.filter-btn[data-filter]').forEach(b => b.classList.remove('active'));
            document.querySelector('.filter-btn[data-filter="all"]')?.classList.add('active');
            if (zoneFilter) zoneFilter.value = '';
            if (wasteFilter) wasteFilter.value = '';
            if (anomaliesCheck) anomaliesCheck.checked = false;
            applyFilters();
        };
    }
    
    // Contrôles carte
    const heatmapBtn = document.getElementById('toggleHeatmap');
    if (heatmapBtn) {
        heatmapBtn.onclick = () => {
            isHeatmap = !isHeatmap;
            heatmapBtn.classList.toggle('active');
            applyFilters();
        };
    }
    
    const clusterBtn = document.getElementById('toggleClustering');
    if (clusterBtn) {
        clusterBtn.onclick = () => {
            isClustering = !isClustering;
            clusterBtn.classList.toggle('active');
            applyFilters();
        };
    }
    
    const autoRefreshBtn = document.getElementById('toggleAutoRefresh');
    if (autoRefreshBtn) {
        autoRefreshBtn.onclick = () => {
            if (autoRefreshInterval) {
                stopAutoRefresh();
                autoRefreshBtn.classList.remove('active');
            } else {
                startAutoRefresh();
                autoRefreshBtn.classList.add('active');
            }
        };
    }
    
    const fitBoundsBtn = document.getElementById('fitBounds');
    if (fitBoundsBtn) {
        fitBoundsBtn.onclick = () => {
            if (currentData && currentData.bins) {
                const bounds = currentData.bins
                    .filter(b => b.latitude && b.longitude)
                    .map(b => [b.latitude, b.longitude]);
                if (bounds.length > 0) {
                    map.fitBounds(bounds, { padding: [50, 50] });
                }
            }
        };
    }
    
    const fullscreenBtn = document.getElementById('toggleFullscreen');
    if (fullscreenBtn) {
        fullscreenBtn.onclick = () => {
            if (!document.fullscreenElement) {
                document.documentElement.requestFullscreen();
                fullscreenBtn.querySelector('i').className = 'fas fa-compress';
            } else {
                document.exitFullscreen();
                fullscreenBtn.querySelector('i').className = 'fas fa-expand';
            }
        };
    }
    
    // Fermer sidebar
    const closeSidebarBtn = document.getElementById('closeSidebar');
    if (closeSidebarBtn) {
        closeSidebarBtn.onclick = () => {
            document.getElementById('sidebarRight')?.classList.remove('active');
        };
    }
}

console.log('✅ Carte interactive chargée');