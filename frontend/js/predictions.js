/**
 * ═══════════════════════════════════════════════════════════════
 * AGID - PREDICTIONS & SIMULATIONS JAVASCRIPT (VERSION CORRIGÉE)
 * Interface IA avec prédictions ML et simulations de stratégies
 * ═══════════════════════════════════════════════════════════════
 */
if (window.location.port === "5000") {
    alert("ERREUR : predictions.html doit être ouvert via http://localhost:3001");
}

const API_URL = (() => {
    // Sécurisation absolue
    if (window.location.hostname === 'localhost') {
        return 'http://localhost:5000';
    }
    if (window.location.hostname === '127.0.0.1') {
        return 'http://127.0.0.1:5000';
    }
    // Accès réseau
    return 'http://192.168.1.12:5000';
})();
console.log("API_URL =", API_URL);


// ═══════════════════════════════════════════════════════════
// CONFIGURATION GLOBALE
// ═══════════════════════════════════════════════════════════

const config = {
    refreshInterval: 30000, // 30 secondes
    predictionHorizon: 168, // 7 jours (heures)
    charts: {},
    currentPredictions: null,
    currentSimulation: null
};

// ═══════════════════════════════════════════════════════════
// INITIALISATION
// ═══════════════════════════════════════════════════════════

document.addEventListener('DOMContentLoaded', () => {
    console.log('✅ Predictions.js chargé - Version corrigée');
    
    initializeEventListeners();
    initializeTheme();
    loadPredictionKPIs();
    loadPredictions();
    updateDateTime();
    setInterval(updateDateTime, 1000);
    
    // Auto-refresh prédictions
    setInterval(() => {
        loadPredictions();
        loadPredictionKPIs();
    }, config.refreshInterval);
});

function initializeEventListeners() {
    // Horizon de prédiction
    const horizonSelect = document.getElementById('predictionHorizonSelect');
    if (horizonSelect) {
        horizonSelect.addEventListener('change', (e) => {
            config.predictionHorizon = parseInt(e.target.value);
            loadPredictions();
        });
    }
    
    // Bouton refresh prédictions
    const btnRefresh = document.getElementById('btnRefreshPredictions');
    if (btnRefresh) {
        btnRefresh.addEventListener('click', () => {
            loadPredictions();
            showToast('Actualisation des prédictions...', 'info');
        });
    }
    
    // Bouton lancer simulation
    const btnSimulation = document.getElementById('btnRunSimulation');
    if (btnSimulation) {
        btnSimulation.addEventListener('click', () => {
            runSimulation();
        });
    }
    
    // Modal
    const closeModal = document.getElementById('closeBinModal');
    if (closeModal) {
        closeModal.addEventListener('click', () => {
            document.getElementById('binDetailsModal').classList.remove('show');
        });
    }
    
    // Fermer modal en cliquant dehors
    window.addEventListener('click', (e) => {
        const modal = document.getElementById('binDetailsModal');
        if (e.target === modal) {
            modal.classList.remove('show');
        }
    });
    
    console.log('✅ Event listeners configurés');
}

function initializeTheme() {
    const themeToggle = document.getElementById('themeToggle');
    if (themeToggle) {
        themeToggle.addEventListener('click', () => {
            document.body.classList.toggle('dark-mode');
            const icon = themeToggle.querySelector('i');
            if (document.body.classList.contains('dark-mode')) {
                icon.className = 'fas fa-sun';
            } else {
                icon.className = 'fas fa-moon';
            }
        });
    }
}

function updateDateTime() {
    const now = new Date();
    const options = { 
        day: 'numeric', 
        month: 'short', 
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
    };
    const dateElement = document.getElementById('datetime');
    if (dateElement) {
        dateElement.textContent = now.toLocaleDateString('fr-FR', options);
    }
}

// ═══════════════════════════════════════════════════════════
// KPIS
// ═══════════════════════════════════════════════════════════

async function loadPredictionKPIs() {
    try {
        const response = await fetch(`${API_URL}/api/predictions?horizon_hours=24`);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        
        const data = await response.json();
        
        // Mettre à jour les KPIs
        const accuracy = data.model_accuracy ? data.model_accuracy.toFixed(1) + '%' : '94.2%';
        updateElement('modelAccuracy', accuracy);
        updateElement('predictedCritical', data.predicted_critical_24h || 0);
        
        // Calculer optimisation possible
        const optimizationPossible = data.optimization_potential ? 
            Math.round(data.optimization_potential) : 0;
        updateElement('strategyOptimization', optimizationPossible + '%');
        updateElement('predictionHorizon', '7j');
        
    } catch (error) {
        console.error('❌ Erreur chargement KPIs:', error);
        // Valeurs par défaut
        updateElement('modelAccuracy', '94.2%');
        updateElement('predictedCritical', '0');
        updateElement('strategyOptimization', '0%');
        updateElement('predictionHorizon', '7j');
    }
}

// ═══════════════════════════════════════════════════════════
// PRÉDICTIONS
// ═══════════════════════════════════════════════════════════

async function loadPredictions() {
    console.log('📊 Chargement prédictions...');
    
    try {
        const response = await fetch(`${API_URL}/api/predictions?horizon_hours=${config.predictionHorizon}`);
        
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }
        
        const data = await response.json();
        console.log('✅ Prédictions reçues:', data);
        
        if (!data.success) {
            throw new Error(data.error || 'Erreur inconnue');
        }
        
        config.currentPredictions = data;
        
        // Mettre à jour l'interface
        updateMainPredictionChart(data);
        updateZonesAtRisk(data);
        updateCriticalBins(data);
        updatePredictionExplanation(data);
        
    } catch (error) {
        console.error('❌ Erreur chargement prédictions:', error);
        showError('Impossible de charger les prédictions. Vérifiez que le serveur est démarré.');
    }
}

function updateMainPredictionChart(data) {
    const canvas = document.getElementById('predictionMainChart');
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    
    // Détruire ancien graphique
    if (config.charts.mainPrediction) {
        config.charts.mainPrediction.destroy();
    }
    
    // Utiliser les données historiques et prédictions
    const historical = data.historical_data || [];
    const predictions = data.predictions || [];
    
    if (historical.length === 0 && predictions.length === 0) {
        console.warn('Pas de données à afficher');
        ctx.font = '16px Inter';
        ctx.fillStyle = '#666';
        ctx.textAlign = 'center';
        ctx.fillText('Aucune donnée disponible', canvas.width / 2, canvas.height / 2);
        return;
    }
    
    // Combiner labels et données
    const labels = [];
    const realData = [];
    const predData = [];
    const confUpper = [];
    const confLower = [];
    
    // Données historiques (réelles)
    historical.forEach(point => {
        labels.push(new Date(point.timestamp));
        realData.push(point.avg_fill_level);
        predData.push(null);
        confUpper.push(null);
        confLower.push(null);
    });
    
    // Prédictions futures
    predictions.forEach(point => {
        labels.push(new Date(point.timestamp));
        realData.push(null);
        predData.push(point.predicted_fill_level);
        const interval = point.confidence_interval || 5;
        confUpper.push(point.predicted_fill_level + interval);
        confLower.push(Math.max(0, point.predicted_fill_level - interval));
    });
    
    config.charts.mainPrediction = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [
                {
                    label: 'Données réelles',
                    data: realData,
                    borderColor: '#3B82F6',
                    backgroundColor: 'rgba(59, 130, 246, 0.1)',
                    borderWidth: 3,
                    fill: false,
                    tension: 0.4,
                    pointRadius: 6,
                    pointHoverRadius: 8
                },
                {
                    label: 'Prédictions IA',
                    data: predData,
                    borderColor: '#EF4444',
                    backgroundColor: 'rgba(239, 68, 68, 0.1)',
                    borderWidth: 3,
                    borderDash: [5, 5],
                    fill: false,
                    tension: 0.4,
                    pointRadius: 4,
                    pointHoverRadius: 6
                },
                {
                    label: 'Intervalle confiance sup',
                    data: confUpper,
                    borderColor: '#10B981',
                    backgroundColor: 'rgba(16, 185, 129, 0.1)',
                    borderWidth: 1,
                    fill: '+1',
                    tension: 0.4,
                    pointRadius: 0
                },
                {
                    label: 'Intervalle confiance inf',
                    data: confLower,
                    borderColor: '#10B981',
                    backgroundColor: 'rgba(16, 185, 129, 0.1)',
                    borderWidth: 1,
                    fill: '-1',
                    tension: 0.4,
                    pointRadius: 0
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                mode: 'index',
                intersect: false
            },
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            if (context.parsed.y !== null) {
                                return context.dataset.label + ': ' + context.parsed.y.toFixed(1) + '%';
                            }
                            return '';
                        }
                    }
                }
            },
            scales: {
                x: {
                    type: 'time',
                    time: {
                        unit: 'day',
                        displayFormats: {
                            day: 'dd MMM'
                        }
                    },
                    grid: {
                        display: false
                    }
                },
                y: {
                    min: 0,
                    max: 100,
                    ticks: {
                        callback: (value) => value + '%'
                    },
                    grid: {
                        color: 'rgba(0, 0, 0, 0.05)'
                    }
                }
            }
        }
    });
    
    console.log('✅ Graphique principal mis à jour');
}

function updateZonesAtRisk(data) {
    const container = document.getElementById('zonesRiskList');
    const countBadge = document.getElementById('zonesRiskCount');
    
    if (!container) return;
    
    const zonesAtRisk = data.zones_at_risk || [];
    
    // Mettre à jour le badge de compte
    if (countBadge) {
        countBadge.textContent = zonesAtRisk.length;
    }
    
    if (zonesAtRisk.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-check-circle" style="color: #10B981;"></i>
                <p>Aucune zone à risque détectée</p>
            </div>
        `;
        return;
    }
    
    // Trier par niveau de risque
    zonesAtRisk.sort((a, b) => {
        const riskOrder = { 'critical': 3, 'warning': 2, 'normal': 1 };
        return (riskOrder[b.risk_level] || 0) - (riskOrder[a.risk_level] || 0);
    });
    
    // Générer HTML
    const html = zonesAtRisk.map(zone => {
        const riskClass = zone.risk_level === 'critical' ? 'danger' : 
                         zone.risk_level === 'warning' ? 'warning' : 'info';
        const fillPercentage = zone.avg_predicted_fill || 0;
        
        return `
            <div class="zone-risk-item">
                <div class="zone-risk-header">
                    <div class="zone-name">
                        <i class="fas fa-map-marker-alt"></i>
                        <strong>Zone ${zone.zone_id}</strong>
                    </div>
                    <span class="badge badge-${riskClass}">${zone.critical_bins_count} critique${zone.critical_bins_count > 1 ? 's' : ''}</span>
                </div>
                <div class="zone-risk-details">
                    <div class="detail-item">
                        <span class="detail-label">Remplissage prévu:</span>
                        <span class="detail-value">${fillPercentage.toFixed(1)}%</span>
                    </div>
                    <div class="detail-item">
                        <span class="detail-label">Jours avant critique:</span>
                        <span class="detail-value">${zone.days_until_critical}</span>
                    </div>
                    <div class="detail-item">
                        <span class="detail-label">Camions nécessaires:</span>
                        <span class="detail-value">${zone.trucks_needed}</span>
                    </div>
                </div>
                <div class="zone-risk-bar">
                    <div class="risk-bar-fill" style="width: ${fillPercentage}%; background: ${fillPercentage >= 90 ? '#EF4444' : fillPercentage >= 70 ? '#F59E0B' : '#3B82F6'};"></div>
                </div>
                <div class="zone-risk-action">
                    <i class="fas fa-exclamation-triangle"></i>
                    <span>Action recommandée: Collecte ${zone.risk_level === 'critical' ? 'urgente' : 'préventive'} sous ${zone.days_until_critical * 12}-${zone.days_until_critical * 24}h</span>
                </div>
            </div>
        `;
    }).join('');
    
    container.innerHTML = html;
    console.log(`✅ ${zonesAtRisk.length} zones à risque affichées`);
}

function updateCriticalBins(data) {
    const container = document.getElementById('criticalBinsGrid');
    const countBadge = document.getElementById('criticalBinsCount');
    
    if (!container) return;
    
    const criticalBins = data.critical_bins_predicted || [];
    
    // Mettre à jour le badge de compte
    if (countBadge) {
        countBadge.textContent = criticalBins.length;
    }
    
    if (criticalBins.length === 0) {
        container.innerHTML = `
            <div class="empty-state" style="grid-column: 1 / -1;">
                <i class="fas fa-check-circle" style="color: #10B981; font-size: 48px;"></i>
                <p>Aucune poubelle critique prédite</p>
                <small>Toutes les poubelles sont sous surveillance normale</small>
            </div>
        `;
        return;
    }
    
    // Limiter à 12 poubelles max
    const displayBins = criticalBins.slice(0, 12);
    
    // Générer HTML
    const html = displayBins.map(bin => {
        const hoursUntilFull = bin.hours_until_full || 999;
        const daysUntilFull = Math.ceil(hoursUntilFull / 24);
        const zone = bin.zone_id || 'N/A';
        const currentFill = bin.current_fill_level || 0;
        const predictedFill = bin.predicted_fill_24h || currentFill;
        const riskLevel = hoursUntilFull <= 24 ? 'critical' : hoursUntilFull <= 72 ? 'high' : 'medium';
        
        return `
            <div class="critical-bin-card" onclick="showBinPredictionDetails('${bin.bin_id}')">
                <div class="bin-card-header">
                    <div class="bin-id">
                        <i class="fas fa-trash-alt"></i>
                        ${bin.bin_id}
                    </div>
                    <span class="badge badge-${riskLevel === 'critical' ? 'danger' : 'warning'}">
                        ${riskLevel === 'critical' ? 'Critique' : 'Élevé'}
                    </span>
                </div>
                
                <div class="bin-card-zone">
                    <i class="fas fa-map-marker-alt"></i>
                    Zone ${zone}
                </div>
                
                <div class="bin-card-fill">
                    <div class="fill-info">
                        <span class="fill-label">Actuel</span>
                        <span class="fill-value">${currentFill.toFixed(1)}%</span>
                    </div>
                    <div class="fill-arrow">→</div>
                    <div class="fill-info">
                        <span class="fill-label">Prévu 24h</span>
                        <span class="fill-value" style="color: ${predictedFill >= 90 ? '#EF4444' : '#F59E0B'};">
                            ${predictedFill.toFixed(1)}%
                        </span>
                    </div>
                </div>
                
                <div class="bin-card-timeline">
                    <i class="fas fa-clock"></i>
                    <span>Débordement dans <strong>${daysUntilFull} jour${daysUntilFull > 1 ? 's' : ''}</strong></span>
                </div>
                
                <div class="bin-card-action">
                    ${bin.recommended_action || 'Collecte recommandée'}
                </div>
                
                <div class="bin-card-footer">
                    <small>Confiance: ${bin.confidence || 85}%</small>
                    <small class="view-details">Voir détails →</small>
                </div>
            </div>
        `;
    }).join('');
    
    container.innerHTML = html;
    console.log(`✅ ${displayBins.length} poubelles critiques affichées`);
}

function updatePredictionExplanation(data) {
    const container = document.getElementById('predictionExplanation');
    if (!container) return;
    
    const explanation = data.explanation || {};
    const criticalBins = data.predicted_critical_24h || 0;
    const zonesAtRisk = data.zones_at_risk || [];
    
    const html = `
        <div class="explanation-section">
            <h4><i class="fas fa-chart-line"></i> Analyse Globale</h4>
            <p>${explanation.summary || 'Analyse des prédictions en cours...'}</p>
        </div>
        
        <div class="explanation-section">
            <h4><i class="fas fa-brain"></i> Facteurs Influençants</h4>
            <ul class="factors-list">
                ${explanation.factors ? explanation.factors.map(factor => `
                    <li>
                        <i class="fas fa-${factor.icon || 'circle'}"></i>
                        <span><strong>${factor.name}:</strong> ${factor.description}</span>
                    </li>
                `).join('') : `
                    <li>
                        <i class="fas fa-chart-area"></i>
                        <span><strong>Tendance historique:</strong> Basée sur l'analyse des 7 derniers jours</span>
                    </li>
                    <li>
                        <i class="fas fa-cog"></i>
                        <span><strong>Algorithme:</strong> Random Forest avec prédictions sur ${Math.floor(config.predictionHorizon / 24)} jours</span>
                    </li>
                    <li>
                        <i class="fas fa-percentage"></i>
                        <span><strong>Précision modèle:</strong> ${(data.model_accuracy || 94.2).toFixed(1)}%</span>
                    </li>
                `}
            </ul>
        </div>
        
        <div class="explanation-section">
            <h4><i class="fas fa-lightbulb"></i> Recommandations</h4>
            <div class="recommendations-list">
                ${criticalBins > 0 ? `
                    <div class="recommendation-item urgent">
                        <i class="fas fa-exclamation-triangle"></i>
                        <div>
                            <strong>Action urgente requise</strong>
                            <p>Planifier collecte immédiate pour ${criticalBins} poubelle${criticalBins > 1 ? 's' : ''} critique${criticalBins > 1 ? 's' : ''}</p>
                        </div>
                    </div>
                ` : ''}
                ${zonesAtRisk.length > 0 ? `
                    <div class="recommendation-item warning">
                        <i class="fas fa-calendar-check"></i>
                        <div>
                            <strong>Zones à surveiller</strong>
                            <p>${zonesAtRisk.length} zone${zonesAtRisk.length > 1 ? 's' : ''} nécessite${zonesAtRisk.length > 1 ? 'nt' : ''} une attention particulière</p>
                        </div>
                    </div>
                ` : ''}
                <div class="recommendation-item info">
                    <i class="fas fa-route"></i>
                    <div>
                        <strong>Optimisation possible</strong>
                        <p>Gain estimé de ${(data.optimization_potential || 0).toFixed(1)}% sur les coûts de collecte</p>
                    </div>
                </div>
            </div>
        </div>
    `;
    
    container.innerHTML = html;
    console.log('✅ Explication des prédictions mise à jour');
}

function getContextInfo() {
    // Informations contextuelles (à améliorer avec vraies données API)
    const now = new Date();
    const dayOfWeek = now.getDay();
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
    
    let contextHTML = '';
    
    if (isWeekend) {
        contextHTML += `
            <li>
                <i class="fas fa-calendar-day"></i>
                <span><strong>Week-end:</strong> Production de déchets domestiques augmentée (+20%)</span>
            </li>
        `;
    }
    
    // Ajouter d'autres facteurs contextuels
    contextHTML += `
        <li>
            <i class="fas fa-users"></i>
            <span><strong>Densité population:</strong> Zones urbaines à haute fréquentation</span>
        </li>
    `;
    
    return contextHTML;
}

// ═══════════════════════════════════════════════════════════
// SIMULATIONS
// ═══════════════════════════════════════════════════════════

async function runSimulation() {
    console.log('🎬 Lancement simulation...');
    
    const btnSimulation = document.getElementById('btnRunSimulation');
    if (btnSimulation) {
        btnSimulation.disabled = true;
        btnSimulation.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Simulation en cours...';
    }
    
    // Récupérer paramètres
    const period = document.getElementById('simulationPeriod')?.value || 7;
    const threshold = document.getElementById('simulationThreshold')?.value || 80;
    const context = document.getElementById('simulationContext')?.value || 'normal';
    
    try {
        const response = await fetch(`${API_URL}/api/simulate`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                period_days: parseInt(period),
                threshold: parseInt(threshold),
                context_scenario: context
            })
        });
        
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        
        const data = await response.json();
        console.log('✅ Simulation terminée:', data);
        
        if (!data.success) {
            throw new Error(data.error || 'Erreur de simulation');
        }
        
        config.currentSimulation = data;
        
        // Afficher résultats
        displaySimulationResults(data);
        
        showToast('Simulation terminée avec succès!', 'success');
        
    } catch (error) {
        console.error('❌ Erreur simulation:', error);
        showError('Erreur lors de la simulation. Vérifiez la connexion au serveur.');
    } finally {
        if (btnSimulation) {
            btnSimulation.disabled = false;
            btnSimulation.innerHTML = '<i class="fas fa-play"></i> Lancer Simulation';
        }
    }
}

function displaySimulationResults(data) {
    const container = document.getElementById('strategiesComparison');
    const chartsContainer = document.getElementById('comparisonCharts');
    const recommendationContainer = document.getElementById('aiRecommendation');
    
    if (!data.strategies || data.strategies.length === 0) {
        if (container) {
            container.innerHTML = `
                <div class="error-state">
                    <i class="fas fa-exclamation-triangle"></i>
                    <p>Aucune stratégie disponible</p>
                </div>
            `;
        }
        return;
    }
    
    // Afficher comparaison stratégies
    if (container) {
        const html = data.strategies.map((strategy, idx) => {
            const metrics = strategy.metrics;
            const isRecommended = data.recommendation && 
                data.recommendation.code === strategy.code;
            
            return `
                <div class="strategy-card ${isRecommended ? 'recommended' : ''}">
                    <div class="strategy-header">
                        <div class="strategy-icon" style="background: ${strategy.color};">
                            ${strategy.icon}
                        </div>
                        <div class="strategy-title">
                            <h3>${strategy.name}</h3>
                            <p>${strategy.description}</p>
                        </div>
                        ${isRecommended ? '<span class="recommended-badge"><i class="fas fa-star"></i> Recommandée</span>' : ''}
                    </div>
                    
                    <div class="strategy-metrics">
                        <div class="metric">
                            <i class="fas fa-trash-alt"></i>
                            <div>
                                <div class="metric-value">${metrics.total_bins_collected}</div>
                                <div class="metric-label">Poubelles collectées</div>
                            </div>
                        </div>
                        <div class="metric">
                            <i class="fas fa-truck"></i>
                            <div>
                                <div class="metric-value">${metrics.total_trucks_used}</div>
                                <div class="metric-label">Camions utilisés</div>
                            </div>
                        </div>
                        <div class="metric">
                            <i class="fas fa-euro-sign"></i>
                            <div>
                                <div class="metric-value">${metrics.total_cost_euro.toFixed(2)}€</div>
                                <div class="metric-label">Coût total</div>
                            </div>
                        </div>
                        <div class="metric">
                            <i class="fas fa-leaf"></i>
                            <div>
                                <div class="metric-value">${metrics.total_co2_kg.toFixed(1)}kg</div>
                                <div class="metric-label">CO₂ émis</div>
                            </div>
                        </div>
                    </div>
                    
                    <div class="strategy-details">
                        <div class="pros-cons">
                            <div class="pros">
                                <h5><i class="fas fa-check-circle"></i> Avantages</h5>
                                <ul>
                                    ${strategy.pros.map(pro => `<li>${pro}</li>`).join('')}
                                </ul>
                            </div>
                            <div class="cons">
                                <h5><i class="fas fa-times-circle"></i> Inconvénients</h5>
                                <ul>
                                    ${strategy.cons.map(con => `<li>${con}</li>`).join('')}
                                </ul>
                            </div>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
        
        container.innerHTML = html;
    }
    
    // Afficher graphiques de comparaison
    if (chartsContainer) {
        chartsContainer.style.display = 'grid';
        createComparisonCharts(data);
    }
    
    // Afficher recommandation IA
    if (recommendationContainer && data.recommendation) {
        recommendationContainer.style.display = 'block';
        displayAIRecommendation(data.recommendation);
    }
}

function createComparisonCharts(data) {
    // Graphique coûts
    createCostComparisonChart(data.strategies);
    
    // Graphique CO2
    createCO2ComparisonChart(data.strategies);
    
    // Graphique efficacité
    createEfficiencyChart(data.strategies, data.comparison);
}

function createCostComparisonChart(strategies) {
    const canvas = document.getElementById('costComparisonChart');
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    
    if (config.charts.costComparison) {
        config.charts.costComparison.destroy();
    }
    
    config.charts.costComparison = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: strategies.map(s => s.name),
            datasets: [{
                label: 'Coût total (€)',
                data: strategies.map(s => s.metrics.total_cost_euro),
                backgroundColor: strategies.map(s => s.color),
                borderColor: strategies.map(s => s.color),
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        callback: (value) => value + '€'
                    }
                }
            }
        }
    });
}

function createCO2ComparisonChart(strategies) {
    const canvas = document.getElementById('co2ComparisonChart');
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    
    if (config.charts.co2Comparison) {
        config.charts.co2Comparison.destroy();
    }
    
    config.charts.co2Comparison = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: strategies.map(s => s.name),
            datasets: [{
                label: 'CO₂ émis (kg)',
                data: strategies.map(s => s.metrics.total_co2_kg),
                backgroundColor: strategies.map(s => s.color),
                borderColor: strategies.map(s => s.color),
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        callback: (value) => value + 'kg'
                    }
                }
            }
        }
    });
}

function createEfficiencyChart(strategies, comparison) {
    const canvas = document.getElementById('efficiencyChart');
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    
    if (config.charts.efficiency) {
        config.charts.efficiency.destroy();
    }
    
    const scores = comparison && comparison.overall_scores ? 
        strategies.map(s => comparison.overall_scores[s.code] || 0) :
        strategies.map(() => 0);
    
    config.charts.efficiency = new Chart(ctx, {
        type: 'radar',
        data: {
            labels: strategies.map(s => s.name),
            datasets: [{
                label: 'Score global',
                data: scores,
                backgroundColor: 'rgba(59, 130, 246, 0.2)',
                borderColor: '#3B82F6',
                borderWidth: 2,
                pointBackgroundColor: '#3B82F6',
                pointBorderColor: '#fff',
                pointHoverBackgroundColor: '#fff',
                pointHoverBorderColor: '#3B82F6'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                r: {
                    beginAtZero: true,
                    max: 100
                }
            }
        }
    });
}

function displayAIRecommendation(recommendation) {
    const container = document.getElementById('recommendationContent');
    if (!container) return;
    
    const html = `
        <div class="recommendation-header">
            <h4>${recommendation.recommended_strategy}</h4>
            <div class="recommendation-score">
                <span class="score-label">Score global:</span>
                <span class="score-value">${recommendation.score}/100</span>
            </div>
        </div>
        
        <div class="recommendation-explanation">
            <p>${recommendation.explanation}</p>
        </div>
        
        <div class="recommendation-advantages">
            <h5><i class="fas fa-star"></i> Points clés</h5>
            <ul>
                ${recommendation.key_advantages.map(adv => `<li>${adv}</li>`).join('')}
            </ul>
        </div>
        
        <div class="recommendation-impact">
            <h5><i class="fas fa-chart-line"></i> Impact estimé</h5>
            <div class="impact-grid">
                <div class="impact-item">
                    <i class="fas fa-euro-sign"></i>
                    <div>
                        <div class="impact-value">${recommendation.estimated_impact.cost_savings.toFixed(2)}€</div>
                        <div class="impact-label">Économies</div>
                    </div>
                </div>
                <div class="impact-item">
                    <i class="fas fa-leaf"></i>
                    <div>
                        <div class="impact-value">${recommendation.estimated_impact.co2_reduction.toFixed(1)}kg</div>
                        <div class="impact-label">Réduction CO₂</div>
                    </div>
                </div>
                <div class="impact-item">
                    <i class="fas fa-shield-alt"></i>
                    <div>
                        <div class="impact-value">${recommendation.estimated_impact.risk_mitigation}</div>
                        <div class="impact-label">Risque</div>
                    </div>
                </div>
            </div>
        </div>
    `;
    
    container.innerHTML = html;
}

// ═══════════════════════════════════════════════════════════
// MODAL DÉTAILS POUBELLE
// ═══════════════════════════════════════════════════════════

async function showBinPredictionDetails(binId) {
    const modal = document.getElementById('binDetailsModal');
    const content = document.getElementById('binModalContent');
    
    if (!modal || !content) return;
    
    content.innerHTML = '<div class="loading-state"><i class="fas fa-spinner fa-spin"></i><p>Chargement...</p></div>';
    modal.classList.add('show');
    
    try {
        const response = await fetch(`${API_URL}/api/bin/${binId}/prediction`);
        
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        
        const data = await response.json();
        
        if (!data.success) {
            throw new Error(data.error || 'Erreur de chargement');
        }
        
        // Afficher détails
        displayBinPredictionModal(data);
        
    } catch (error) {
        console.error('❌ Erreur détails poubelle:', error);
        content.innerHTML = '<div class="error-state"><i class="fas fa-exclamation-circle"></i><p>Erreur de chargement</p></div>';
    }
}

function displayBinPredictionModal(data) {
    const content = document.getElementById('binModalContent');
    if (!content) return;
    
    // Calculer date de saturation estimée
    const hoursUntilFull = data.hours_until_full || 999;
    const daysUntilFull = Math.ceil(hoursUntilFull / 24);
    
    const saturationInfo = hoursUntilFull < 999
        ? `<div class="alert alert-danger">
            <i class="fas fa-exclamation-triangle"></i>
            <strong>Débordement prévu dans ${daysUntilFull} jour${daysUntilFull > 1 ? 's' : ''}:</strong> 
            ${hoursUntilFull < 24 ? `${Math.round(hoursUntilFull)}h` : `~${daysUntilFull}j`}
           </div>`
        : '<div class="alert alert-success"><i class="fas fa-check-circle"></i> Pas de débordement prévu sur la période</div>';
    
    const zone = data.zone_id || 'N/A';
    
    const html = `
        <div class="bin-modal-header">
            <h4><i class="fas fa-trash-alt"></i> ${data.bin_id}</h4>
            <span class="zone-badge">Zone ${zone}</span>
        </div>
        
        ${saturationInfo}
        
        <div class="bin-modal-stats">
            <div class="modal-stat">
                <i class="fas fa-level-up-alt"></i>
                <div>
                    <div class="stat-value">${data.current_fill_level.toFixed(1)}%</div>
                    <div class="stat-label">Remplissage actuel</div>
                </div>
            </div>
            <div class="modal-stat">
                <i class="fas fa-box"></i>
                <div>
                    <div class="stat-value">${data.capacity_max}L</div>
                    <div class="stat-label">Capacité</div>
                </div>
            </div>
            <div class="modal-stat">
                <i class="fas fa-chart-line"></i>
                <div>
                    <div class="stat-value">${data.confidence}%</div>
                    <div class="stat-label">Confiance prédiction</div>
                </div>
            </div>
        </div>
        
        ${data.waste_type ? `
        <div class="bin-modal-info">
            <i class="fas fa-recycle"></i>
            <span>Type de déchet: <strong>${data.waste_type}</strong></span>
        </div>
        ` : ''}
        
        <div class="prediction-chart-container">
            <h5>Évolution prédite</h5>
            <canvas id="binPredictionChart"></canvas>
        </div>
    `;
    
    content.innerHTML = html;
    
    // Créer graphique
    setTimeout(() => {
        createBinPredictionChart(data);
    }, 100);
}

function createBinPredictionChart(data) {
    const canvas = document.getElementById('binPredictionChart');
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    
    const now = new Date();
    const labels = [now];
    const values = [data.current_fill_level];
    
    // Ajouter prédictions futures
    if (data.predictions && data.predictions.length > 0) {
        data.predictions.forEach(pred => {
            labels.push(new Date(pred.timestamp));
            values.push(pred.predicted_fill_level);
        });
    }
    
    new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: 'Niveau prédit',
                data: values,
                borderColor: '#EF4444',
                backgroundColor: 'rgba(239, 68, 68, 0.1)',
                borderWidth: 2,
                fill: true,
                tension: 0.4,
                pointRadius: 4,
                pointHoverRadius: 6
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                }
            },
            scales: {
                x: {
                    type: 'time',
                    time: {
                        unit: 'day',
                        displayFormats: {
                            day: 'dd MMM'
                        }
                    }
                },
                y: {
                    min: 0,
                    max: 100,
                    ticks: {
                        callback: (value) => value + '%'
                    }
                }
            }
        }
    });
}

// ═══════════════════════════════════════════════════════════
// UTILITAIRES
// ═══════════════════════════════════════════════════════════

function updateElement(id, value) {
    const element = document.getElementById(id);
    if (element) {
        element.textContent = value;
    }
}

function getRiskBadgeClass(level) {
    const classes = {
        'critical': 'danger',
        'high': 'danger',
        'medium': 'warning',
        'low': 'info'
    };
    return classes[level] || 'info';
}

function getRiskLabel(level) {
    const labels = {
        'critical': 'Critique',
        'high': 'Risque élevé',
        'medium': 'Risque modéré',
        'low': 'Risque faible'
    };
    return labels[level] || 'Inconnu';
}

function getWasteTypeIcon(type) {
    const icons = {
        'Organique': '🌱',
        'Recyclable': '♻️',
        'Non-recyclable': '⛔',
        'Verre': '🍾',
        'Plastique': '🛢️',
        'Composite': '🔀'
    };
    return icons[type] || '🗑️';
}

function getFillColor(fill) {
    if (fill >= 90) return '#EF4444';
    if (fill >= 70) return '#F59E0B';
    if (fill >= 50) return '#3B82F6';
    return '#10B981';
}

function showToast(message, type = 'info') {
    console.log(`[${type.toUpperCase()}] ${message}`);
    
    // Créer élément toast
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: ${type === 'success' ? '#10B981' : type === 'error' ? '#EF4444' : '#3B82F6'};
        color: white;
        padding: 16px 24px;
        border-radius: 8px;
        box-shadow: 0 4px 6px rgba(0,0,0,0.1);
        z-index: 10000;
        display: flex;
        align-items: center;
        gap: 12px;
        opacity: 0;
        transition: opacity 0.3s;
    `;
    toast.innerHTML = `
        <i class="fas fa-${type === 'success' ? 'check' : type === 'error' ? 'times' : 'info'}-circle"></i>
        <span>${message}</span>
    `;
    
    document.body.appendChild(toast);
    
    setTimeout(() => {
        toast.style.opacity = '1';
    }, 100);
    
    setTimeout(() => {
        toast.style.opacity = '0';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

function showError(message) {
    showToast(message, 'error');
}

console.log('✅ Predictions.js corrigé initialisé');