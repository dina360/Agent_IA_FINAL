/**
 * ═══════════════════════════════════════════════════════════════
 * AGID - FLEET & TOURNÉES (VERSION FINALE)
 * Utilise données réelles: trucks.csv, bin.csv, iot_reading.csv
 * Intégration: TruckAgent, RoutingAgent, DecisionAgent
 * ═══════════════════════════════════════════════════════════════
 */

// ═══════════════════════════════════════════════════════════════
// CONFIGURATION
// ═══════════════════════════════════════════════════════════════

const CONFIG = {
    API_URL: 'http://localhost:5000',
    REFRESH_INTERVAL: 5000, // 5 secondes
    MAP_CENTER: [48.8566, 2.3522],
    MAP_ZOOM: 12
};

// ═══════════════════════════════════════════════════════════════
// VARIABLES GLOBALES
// ═══════════════════════════════════════════════════════════════

let map = null;
let fleetData = [];
let binsToCollect = [];
let selectedBins = [];
let currentThreshold = 80;
let selectedZone = null;
let optimizationResult = null;
let routeLayer = null;
let markersLayer = null;
let currentOptimizationResult = null;  // Pour stocker le dernier résultat d'optimisation

// ═══════════════════════════════════════════════════════════════
// INITIALISATION
// ═══════════════════════════════════════════════════════════════

document.addEventListener('DOMContentLoaded', () => {
    console.log('✅ Fleet.js - Initialisation...');
    
    initMap();
    initEventListeners();
    initDateTime();
    loadFleetData();
    loadBinsForCollection();
    
    // Rafraîchissement auto
    setInterval(() => {
        loadFleetData();
    }, CONFIG.REFRESH_INTERVAL);
    
    console.log('✅ Fleet interface prête');
});

// ═══════════════════════════════════════════════════════════════
// CARTE LEAFLET
// ═══════════════════════════════════════════════════════════════

function initMap() {
    map = L.map('mapFleet').setView(CONFIG.MAP_CENTER, CONFIG.MAP_ZOOM);
    
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
        maxZoom: 19
    }).addTo(map);
    
    markersLayer = L.layerGroup().addTo(map);
    
    console.log('✅ Carte initialisée');
}

// ═══════════════════════════════════════════════════════════════
// CHARGEMENT FLOTTE (API /api/fleet)
// ═══════════════════════════════════════════════════════════════

async function loadFleetData() {
    try {
        const response = await fetch(`${CONFIG.API_URL}/api/fleet`);
        
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }
        
        const data = await response.json();
        
        fleetData = data.fleet || [];
        
        // Mettre à jour KPIs
        updateFleetKPIs(data.summary);
        
        // Afficher liste camions
        displayFleetList(fleetData);
        
        // Afficher marqueurs carte
        displayFleetOnMap(fleetData);
        
    } catch (error) {
        console.error('❌ Erreur chargement flotte:', error);
    }
}

function updateFleetKPIs(summary) {
    document.getElementById('totalTrucks').textContent = summary.total || 0;
    document.getElementById('availableTrucks').textContent = summary.available || 0;
    document.getElementById('electricTrucks').textContent = summary.electric || 0;
    document.getElementById('truckIssues').textContent = summary.issues || 0;
}

function displayFleetList(trucks) {
    const listEl = document.getElementById('fleetList');
    if (!listEl) return;
    
    if (trucks.length === 0) {
        listEl.innerHTML = '<p style="color: #b0bec5; text-align: center; padding: 20px;">Aucun camion</p>';
        return;
    }
    
    let html = '';
    
    trucks.forEach(truck => {
        const statusClass = getStatusClass(truck.status);
        const typeClass = getTruckTypeClass(truck.type);
        const loadColor = getMetricColor(truck.load);
        const batteryColor = getMetricColor(truck.battery, true);
        
        html += `
            <div class="truck-card" onclick="showTruckDetails('${truck.id}')">
                <div class="truck-card-header">
                    <div class="truck-id">
                        <i class="fas fa-truck"></i>
                        ${truck.id}
                    </div>
                    <span class="truck-type-badge ${typeClass}">${truck.type}</span>
                </div>
                
                <div class="truck-status ${statusClass}">
                    ${getStatusText(truck.status)}
                </div>
                
                <p style="font-size: 0.85rem; color: #b0bec5; margin: 8px 0;">
                </p>
                
                <div class="truck-metrics">
                    <div class="truck-metric">
                        <div class="truck-metric-label">Charge</div>
                        <div class="truck-metric-value" style="color: ${loadColor};">${truck.load}%</div>
                        <div class="truck-metric-bar">
                            <div class="truck-metric-fill ${getMetricFillClass(truck.load)}" style="width: ${truck.load}%;"></div>
                        </div>
                    </div>
                    
                    <div class="truck-metric">
                        <div class="truck-metric-label">${truck.type === 'Electrique' ? 'Batterie' : 'Carburant'}</div>
                        <div class="truck-metric-value" style="color: ${batteryColor};">${truck.battery}%</div>
                        <div class="truck-metric-bar">
                            <div class="truck-metric-fill ${getMetricFillClass(truck.battery, true)}" style="width: ${truck.battery}%;"></div>
                        </div>
                    </div>
                </div>
            </div>
        `;
    });
    
    listEl.innerHTML = html;
}

function displayFleetOnMap(trucks) {
    markersLayer.clearLayers();
    
    trucks.forEach(truck => {
        const depot = truck.depot_location || { lat: 48.8566, lon: 2.3522 };
        
        const iconClass = getStatusIconClass(truck.status);
        const statusColor = getStatusColor(truck.status);
        
        const icon = L.divIcon({
            className: 'truck-marker',
            html: `
                <div class="truck-marker-icon ${iconClass}" style="border-color: ${statusColor}; color: ${statusColor};">
                    <i class="fas fa-truck"></i>
                </div>
            `,
            iconSize: [36, 36]
        });
        
        const marker = L.marker([depot.lat, depot.lon], { icon: icon })
            .bindPopup(`
                <div style="font-family: 'Inter', sans-serif;">
                    <strong style="font-size: 1.1rem;">${truck.id}</strong><br>
                    <span style="color: ${statusColor};">● ${getStatusText(truck.status)}</span><br>
                    📦 Charge: ${truck.load}% | 🔋 ${truck.battery}%<br>
                    <button onclick="showTruckDetails('${truck.id}')" style="margin-top: 8px; padding: 6px 12px; background: #4CAF50; color: white; border: none; border-radius: 4px; cursor: pointer;">
                        <i class="fas fa-info-circle"></i> Détails
                    </button>
                </div>
            `)
            .addTo(markersLayer);
    });
}

// ═══════════════════════════════════════════════════════════════
// SÉLECTION COLLECTE (API /api/bins-for-collection)
// ═══════════════════════════════════════════════════════════════

async function loadBinsForCollection() {
    try {
        const response = await fetch(`${CONFIG.API_URL}/api/bins-for-collection`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                threshold: currentThreshold,
                zone: selectedZone
            })
        });
        
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }
        
        const data = await response.json();
        
        binsToCollect = data.bins || [];
        selectedBins = binsToCollect; // Toutes sélectionnées par défaut
        
        // Mettre à jour UI
        document.getElementById('binsToCollect').textContent = data.summary.count || 0;
        document.getElementById('totalWeight').textContent = `${data.summary.total_weight_kg || 0} kg`;
        
        // Remplir sélecteur zones
        populateZoneSelector(data.summary.zones || []);
        
        // Activer bouton optimiser si des bins
        const btnOptimize = document.getElementById('btnOptimize');
        if (data.summary.count > 0) {
            btnOptimize.removeAttribute('disabled');
        } else {
            btnOptimize.setAttribute('disabled', 'true');
        }
        
        // Afficher bins sur carte
        displayBinsOnMap(binsToCollect);
        
    } catch (error) {
        console.error('❌ Erreur chargement bins:', error);
    }
}

function populateZoneSelector(zones) {
    const selector = document.getElementById('zoneSelector');
    if (!selector) return;
    
    let html = '<option value="">Toutes les zones</option>';
    zones.forEach(zone => {
        html += `<option value="${zone}">${zone}</option>`;
    });
    
    selector.innerHTML = html;
}

function displayBinsOnMap(bins) {
    bins.forEach(bin => {
        const fillLevel = bin.fill_level || 0;
        const color = fillLevel >= 90 ? '#f44336' : fillLevel >= 80 ? '#FF9800' : '#4CAF50';
        
        const marker = L.circleMarker([bin.latitude, bin.longitude], {
            radius: 6,
            fillColor: color,
            color: 'white',
            weight: 2,
            opacity: 1,
            fillOpacity: 0.8
        })
        .bindPopup(`
            <div style="font-family: 'Inter', sans-serif;">
                <strong>${bin.bin_id}</strong><br>
                📍 ${bin.zone_id}<br>
                📊 Remplissage: <strong style="color: ${color};">${fillLevel}%</strong><br>
                ⚖️ Poids estimé: ${bin.estimated_weight_kg} kg<br>
                🗑️ ${bin.waste_type}
            </div>
        `)
        .addTo(markersLayer);
    });
}

// ═══════════════════════════════════════════════════════════════
// OPTIMISATION TOURNÉE (API /api/optimize-fleet-route)
// ═══════════════════════════════════════════════════════════════

async function optimizeRoute() {
    if (selectedBins.length === 0) {
        alert('Aucune poubelle sélectionnée');
        return;
    }
    
    console.log(`🚀 Optimisation de ${selectedBins.length} poubelles...`);
    
    // Trouver premier camion disponible
    const availableTruck = fleetData.find(t => t.status === 'IDLE');
    const truckId = availableTruck ? availableTruck.id : null;
    
    try {
        const response = await fetch(`${CONFIG.API_URL}/api/optimize-fleet-route`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                bins: selectedBins,
                truck_id: truckId
            })
        });
        
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }
        
        const data = await response.json();
        
        if (!data.success) {
            throw new Error(data.error || 'Erreur optimisation');
        }
        
        optimizationResult = data;
        
        // Afficher route sur carte
        displayOptimizedRoute(data);
        
        // Afficher résultats sidebar droite
        displayOptimizationResults(data);
        
        console.log('✅ Optimisation réussie');
        
    } catch (error) {
        console.error('❌ Erreur optimisation:', error);
        alert(`Erreur: ${error.message}`);
    }
}

function displayOptimizedRoute(data) {
    // Effacer route précédente
    if (routeLayer) {
        map.removeLayer(routeLayer);
    }
    
    const route = data.route || [];
    const depot = data.depot || { lat: 48.8566, lon: 2.3522 };
    
    if (route.length === 0) return;
    
    // Créer points route
    const points = [];
    points.push([depot.lat, depot.lon]);
    
    route.forEach(bin => {
        points.push([bin.latitude, bin.longitude]);
    });
    
    points.push([depot.lat, depot.lon]);
    
    // Tracer ligne
    routeLayer = L.polyline(points, {
        color: '#97170e',
        weight: 4,
        opacity: 0.8,
        dashArray: '10, 10'
    }).addTo(map);
    
    // Marqueur dépôt
    L.marker([depot.lat, depot.lon], {
        icon: L.divIcon({
            className: 'depot-marker',
            html: '<div class="depot-marker" style="font-size: 1.5rem;">🏢</div>',
            iconSize: [40, 40]
        })
    }).bindPopup('<strong>🏢 Dépôt</strong>').addTo(map);
    
    // Numéros d'ordre
    route.forEach((bin, index) => {
        L.marker([bin.latitude, bin.longitude], {
            icon: L.divIcon({
                className: 'route-number',
                html: `
                    <div style="
                        background: linear-gradient(135deg, #FF9800, #F57C00);
                        width: 30px;
                        height: 30px;
                        border-radius: 50%;
                        border: 3px solid white;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        font-weight: 700;
                        color: white;
                        box-shadow: 0 2px 8px rgba(0,0,0,0.3);
                    ">${index + 1}</div>
                `,
                iconSize: [30, 30]
            })
        }).addTo(map);
    });
    
    // Zoom sur route
    map.fitBounds(routeLayer.getBounds(), { padding: [50, 50] });
}

function displayOptimizationResults(data) {
    const contentEl = document.getElementById('optimizationContent');
    if (!contentEl) return;
    
    const metrics = data.metrics;
    const truck = data.truck;
    const ai = data.ai_explanation;
    
    // Stocker le résultat pour l'export PDF
    currentOptimizationResult = data;
    
    contentEl.innerHTML = `
        <div class="route-summary">
            <h4><i class="fas fa-check-circle"></i> Tournée Optimisée</h4>
            <div class="route-stats">
                <div class="route-stat">
                    <div class="route-stat-label">Distance</div>
                    <div class="route-stat-value">${metrics.total_distance_km} km</div>
                </div>
                <div class="route-stat">
                    <div class="route-stat-label">Durée</div>
                    <div class="route-stat-value">${Math.floor(metrics.total_time_min / 60)}h${metrics.total_time_min % 60}m</div>
                </div>
                <div class="route-stat">
                    <div class="route-stat-label">Coût</div>
                    <div class="route-stat-value">${metrics.total_cost_eur}€</div>
                </div>
                <div class="route-stat">
                    <div class="route-stat-label">CO₂</div>
                    <div class="route-stat-value">${metrics.total_co2_kg} kg</div>
                </div>
                <div class="route-stat">
                    <div class="route-stat-label">Poids</div>
                    <div class="route-stat-value">${metrics.total_weight_kg} kg</div>
                </div>
                <div class="route-stat">
                    <div class="route-stat-label">Arrivée</div>
                    <div class="route-stat-value">${metrics.arrival_time}</div>
                </div>
            </div>
        </div>
        
        <div class="ai-explanation">
            <h4><i class="fas fa-brain"></i> Analyse IA (DecisionAgent)</h4>
            <p><strong>${ai.summary}</strong></p>
            ${ai.reasons.map(r => `<p style="margin: 8px 0;">• ${r}</p>`).join('')}
            <p style="margin-top: 12px; padding-top: 12px; border-top: 1px solid rgba(255,255,255,0.1);">
                <strong style="color: #4CAF50;">${ai.recommendation}</strong><br>
                <small style="color: #b0bec5;">Confiance: ${ai.confidence}%</small>
            </p>
        </div>
        
        <div style="margin-top: 20px; padding: 16px; background: rgba(255,255,255,0.05); border-radius: 12px;">
            <h4 style="margin: 0 0 12px 0; font-size: 0.9rem; color: #fff;">
                <i class="fas fa-truck"></i> Camion assigné
            </h4>
            <p style="margin: 0; font-size: 0.85rem; color: #b0bec5;">
                <strong style="color: #fff;">${truck.id}</strong> - ${truck.type}<br>
                📦 ${truck.capacity_kg} kg | 🌱 ${truck.co2_per_km} kg/km | 💰 ${truck.cost_per_km}€/km
            </p>
        </div>
        
        <div class="route-actions">
            <button class="btn-primary" onclick="exportFleetToPDF()">
                <i class="fas fa-file-pdf"></i> Exporter PDF
            </button>
            <button class="btn-secondary" onclick="clearRoute()">
                <i class="fas fa-eraser"></i> Effacer route
            </button>
        </div>
    `;
}
// ═══════════════════════════════════════════════════════════════
// GESTION ÉVÉNEMENTS
// ═══════════════════════════════════════════════════════════════

function initEventListeners() {
    // Boutons seuil
    document.querySelectorAll('.threshold-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            document.querySelectorAll('.threshold-btn').forEach(b => b.classList.remove('active'));
            e.target.classList.add('active');
            
            currentThreshold = parseInt(e.target.dataset.threshold);
            loadBinsForCollection();
        });
    });
    
    // Sélecteur zone
    const zoneSelector = document.getElementById('zoneSelector');
    if (zoneSelector) {
        zoneSelector.addEventListener('change', (e) => {
            selectedZone = e.target.value || null;
            loadBinsForCollection();
        });
    }
    
    // Bouton optimiser
    const btnOptimize = document.getElementById('btnOptimize');
    if (btnOptimize) {
        btnOptimize.addEventListener('click', optimizeRoute);
    }
    
    // Bouton afficher dépôt
    const btnShowDepot = document.getElementById('btnShowDepot');
    if (btnShowDepot) {
        btnShowDepot.addEventListener('click', () => {
            map.setView(CONFIG.MAP_CENTER, CONFIG.MAP_ZOOM);
        });
    }
    
    // Bouton effacer route
    const btnClearRoute = document.getElementById('btnClearRoute');
    if (btnClearRoute) {
        btnClearRoute.addEventListener('click', clearRoute);
    }
    const exportPDFBtn = document.getElementById('btnExportPDF');
    if (exportPDFBtn) {
        exportPDFBtn.addEventListener('click', exportFleetToPDF);
    }
    // Fermer modal camion
    const closeModal = document.getElementById('closeTruckModal');
    if (closeModal) {
        closeModal.addEventListener('click', () => {
            document.getElementById('truckModal').style.display = 'none';
        });
    }
}
function showNotification(message, type = 'info') {
    const notification = document.createElement('div');
    notification.className = `notification notification-${type} show`;
    
    const icons = {
        success: 'check-circle',
        error: 'times-circle',
        warning: 'exclamation-triangle',
        info: 'info-circle'
    };
    
    notification.innerHTML = `
        <i class="fas fa-${icons[type]}"></i>
        <span>${message}</span>
    `;
    
    notification.style.cssText = `
        position: fixed;
        top: 80px;
        right: 20px;
        background: ${type === 'success' ? '#4CAF50' : type === 'error' ? '#f44336' : type === 'warning' ? '#FF9800' : '#2196F3'};
        color: white;
        padding: 15px 20px;
        border-radius: 8px;
        box-shadow: 0 4px 12px rgba(0,0,0,0.2);
        z-index: 10000;
        opacity: 0;
        transition: opacity 0.3s;
    `;
    
    document.body.appendChild(notification);
    
    setTimeout(() => {
        notification.style.opacity = '1';
    }, 10);
    
    setTimeout(() => {
        notification.style.opacity = '0';
        setTimeout(() => notification.remove(), 300);
    }, 3000);
}
// ═══════════════════════════════════════════════════════════════
// FONCTIONS UTILITAIRES
// ═══════════════════════════════════════════════════════════════

function showTruckDetails(truckId) {
    const truck = fleetData.find(t => t.id === truckId);
    if (!truck) return;
    
    const modal = document.getElementById('truckModal');
    const detailsEl = document.getElementById('truckDetails');
    
    if (!modal || !detailsEl) return;
    
    let issuesHtml = '';
    const issues = [];
    
    if (truck.status === 'MAINTENANCE') {
        issues.push({
            severity: 'critical',
            message: `Maintenance requise : ${truck.maintenance}`,
            action: 'Intervention urgente au garage'
        });
    }
    
    if (truck.battery < 20) {
        issues.push({
            severity: 'warning',
            message: `${truck.type === 'Electrique' ? 'Batterie' : 'Carburant'} faible (${truck.battery}%)`,
            action: 'Recharge/Ravitaillement requis'
        });
    }
    
    if (truck.load > 90) {
        issues.push({
            severity: 'warning',
            message: `Capacité maximale atteinte (${truck.load}%)`,
            action: 'Retour au dépôt pour vidage'
        });
    }
    
    if (issues.length > 0) {
        issuesHtml = `
            <div class="truck-detail-section">
                <h4><i class="fas fa-exclamation-triangle"></i> Alertes</h4>
                <ul class="truck-issues-list">
                    ${issues.map(issue => `
                        <li class="truck-issue-item issue-${issue.severity}">
                            <i class="fas fa-exclamation-circle"></i>
                            <div class="issue-content">
                                <div class="issue-message">${issue.message}</div>
                                <div class="issue-action">${issue.action}</div>
                            </div>
                        </li>
                    `).join('')}
                </ul>
            </div>
        `;
    }
    
    detailsEl.innerHTML = `
        <div class="truck-detail-section">
            <h4><i class="fas fa-info-circle"></i> Informations</h4>
            <div class="truck-detail-grid">
                <div class="truck-detail-item">
                    <label>ID</label>
                    <value>${truck.id}</value>
                </div>
                <div class="truck-detail-item">
                    <label>Type</label>
                    <value>${truck.type}</value>
                </div>
                <div class="truck-detail-item">
                    <label>Chauffeur</label>
                    <value>${truck.driver}</value>
                </div>
                <div class="truck-detail-item">
                    <label>Statut</label>
                    <value>${getStatusText(truck.status)}</value>
                </div>
                <div class="truck-detail-item">
                    <label>Capacité</label>
                    <value>${truck.capacity_kg} kg</value>
                </div>
                <div class="truck-detail-item">
                    <label>CO₂/km</label>
                    <value>${truck.co2_per_km} kg</value>
                </div>
            </div>
        </div>
        
        ${issuesHtml}
        
        <div class="truck-detail-section">
            <h4><i class="fas fa-gauge"></i> Métriques temps réel</h4>
            <div style="margin-bottom: 16px;">
                <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
                    <span style="font-size: 0.85rem; color: #b0bec5;">Charge</span>
                    <span style="font-weight: 700; color: ${getMetricColor(truck.load)};">${truck.load}%</span>
                </div>
                <div style="height: 8px; background: rgba(255,255,255,0.1); border-radius: 4px; overflow: hidden;">
                    <div class="${getMetricFillClass(truck.load)}" style="width: ${truck.load}%; height: 100%;"></div>
                </div>
            </div>
            
            <div>
                <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
                    <span style="font-size: 0.85rem; color: #b0bec5;">${truck.type === 'Electrique' ? 'Batterie' : 'Carburant'}</span>
                    <span style="font-weight: 700; color: ${getMetricColor(truck.battery, true)};">${truck.battery}%</span>
                </div>
                <div style="height: 8px; background: rgba(255,255,255,0.1); border-radius: 4px; overflow: hidden;">
                    <div class="${getMetricFillClass(truck.battery, true)}" style="width: ${truck.battery}%; height: 100%;"></div>
                </div>
            </div>
        </div>
    `;
    
    modal.style.display = 'flex';
}

function clearRoute() {
    if (routeLayer) {
        map.removeLayer(routeLayer);
        routeLayer = null;
    }
    
    optimizationResult = null;
    
    const contentEl = document.getElementById('optimizationContent');
    if (contentEl) {
        contentEl.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-route"></i>
                <p>Cliquez sur "Optimiser" pour générer une tournée intelligente</p>
            </div>
        `;
    }
}


async function exportFleetToPDF() {
    try {
        console.log('📄 Début export PDF flotte...');
        
        // Vérifier qu'il y a des données
        if (!fleetData || fleetData.length === 0) {
            showNotification('⚠️ Aucune donnée flotte à exporter', 'warning');
            return;
        }
        
        if (!currentOptimizationResult) {
            showNotification('⚠️ Veuillez d\'abord optimiser une tournée', 'warning');
            return;
        }
        
        showNotification('Génération du PDF flotte...', 'info');
        
        // Préparer les données pour le PDF
        const exportData = {
            fleet_data: {
                fleet: fleetData,
                summary: {
                    total: document.getElementById('totalTrucks')?.textContent || 0,
                    available: document.getElementById('availableTrucks')?.textContent || 0,
                    in_service: fleetData.filter(t => t.status === 'available' || t.status === 'busy').length,
                    electric: document.getElementById('electricTrucks')?.textContent || 0,
                    maintenance: fleetData.filter(t => t.status === 'maintenance').length
                }
            },
            optimization_data: currentOptimizationResult
        };
        
        console.log('📤 Envoi requête PDF flotte...');
        
        // Appel API
        const response = await fetch(`${CONFIG.API_URL}/api/export/fleet-pdf`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(exportData)
        });
        
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(`HTTP ${response.status}: ${JSON.stringify(errorData)}`);
        }
        
        // Télécharger le PDF
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `AGID_Flotte_${new Date().toISOString().split('T')[0]}.pdf`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
        
        console.log('✅ PDF flotte téléchargé');
        showNotification('✅ PDF téléchargé avec succès !', 'success');
        
    } catch (error) {
        console.error('❌ Erreur export PDF flotte:', error);
        showNotification(`Erreur export PDF: ${error.message}`, 'error');
    }
}
function initDateTime() {
    function updateDateTime() {
        const now = new Date();
        const options = {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
        };
        document.getElementById('datetime').textContent = now.toLocaleDateString('fr-FR', options);
    }
    
    updateDateTime();
    setInterval(updateDateTime, 1000);
}

// Helpers UI
function getStatusClass(status) {
    const classes = {
        'IDLE': 'status-available',
        'EN_ROUTE': 'status-busy',
        'COLLECTING': 'status-collecting',
        'MAINTENANCE': 'status-maintenance'
    };
    return classes[status] || 'status-busy';
}

function getStatusText(status) {
    const texts = {
        'IDLE': 'Disponible',
        'EN_ROUTE': 'En route',
        'COLLECTING': 'En collecte',
        'MAINTENANCE': 'Maintenance'
    };
    return texts[status] || status;
}

function getStatusIconClass(status) {
    const classes = {
        'IDLE': 'available',
        'EN_ROUTE': 'busy',
        'COLLECTING': 'collecting',
        'MAINTENANCE': 'maintenance'
    };
    return classes[status] || 'busy';
}

function getStatusColor(status) {
    const colors = {
        'IDLE': '#4CAF50',
        'EN_ROUTE': '#2196F3',
        'COLLECTING': '#FF9800',
        'MAINTENANCE': '#f44336'
    };
    return colors[status] || '#2196F3';
}

function getTruckTypeClass(type) {
    if (type.toLowerCase().includes('elec')) return 'truck-type-electric';
    if (type.toLowerCase().includes('hybrid')) return 'truck-type-hybrid';
    return 'truck-type-diesel';
}

function getMetricColor(value, isReverse = false) {
    if (isReverse) {
        if (value < 20) return '#f44336';
        if (value < 50) return '#FF9800';
        return '#4CAF50';
    } else {
        if (value > 90) return '#f44336';
        if (value > 70) return '#FF9800';
        return '#4CAF50';
    }
}

function getMetricFillClass(value, isReverse = false) {
    if (isReverse) {
        if (value < 20) return 'fill-critical';
        if (value < 50) return 'fill-warning';
        return 'fill-good';
    } else {
        if (value > 90) return 'fill-critical';
        if (value > 70) return 'fill-warning';
        return 'fill-good';
    }
}

console.log('✅ Fleet.js chargé');