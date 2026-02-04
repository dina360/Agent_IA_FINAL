/**
 * ═══════════════════════════════════════════════════════════════
 * AGID - MAP OPTIMIZER ULTRA CORRIGÉ
 * Version: 4.0 FINALE
 * 
 * ✅ Toutes erreurs Leaflet RÉSOLUES
 * ✅ Animation automatique de la route
 * ✅ Design professionnel amélioré
 * ✅ Durées au lieu de dates/heures
 * ═══════════════════════════════════════════════════════════════
 */

class MapOptimizer {
    constructor() {
        this.config = {
            API_URL: 'http://localhost:5000',
            DEPOT_LOCATION: { 
                lat: 48.8566, 
                lon: 2.3522, 
                name: 'Dépôt Central Paris'
            },
            AVG_SPEED_KMH: 30,
            STOP_TIME_MIN: 5,
            IMAGES_PATH: './images/'
        };

        this.selectedBins = new Map();
        this.optimizationResult = null;
        this.routeDetails = [];
        this.routePolyline = null;
        this.routeMarkers = [];
        this.animationMarker = null;
        this.animationInterval = null;
        
        console.log('✅ MapOptimizer initialisé');
    }

    // ═══════════════════════════════════════════════════════════
    // GESTION DE LA SÉLECTION
    // ═══════════════════════════════════════════════════════════
    
    toggleBinSelection(bin) {
        const binId = bin.bin_id;
        
        if (this.selectedBins.has(binId)) {
            this.selectedBins.delete(binId);
            this.showNotification(`${binId} retirée de la sélection`, 'info');
        } else {
            const enrichedBin = this.enrichBinData(bin);
            this.selectedBins.set(binId, enrichedBin);
            this.showNotification(`${binId} ajoutée à la collecte`, 'success');
        }
        
        this.updateSelectionUI();
        this.updateMapMarkers();
    }
    
    enrichBinData(bin) {
        const fillLevel = this.safeNumber(bin.fill_level, 50);
        const capacity = this.safeNumber(bin.capacity_max, 240);
        const weight = fillLevel * capacity * 0.0025;
        
        return {
            bin_id: bin.bin_id || 'BIN-UNKNOWN',
            latitude: this.safeNumber(bin.latitude, this.config.DEPOT_LOCATION.lat),
            longitude: this.safeNumber(bin.longitude, this.config.DEPOT_LOCATION.lon),
            fill_level: fillLevel,
            capacity_max: capacity,
            estimated_weight_kg: Math.round(weight * 10) / 10,
            waste_type: bin.waste_type || 'Menager',
            zone_id: bin.zone_id || 'ZONE_01',
            battery: this.safeNumber(bin.battery, 80),
            temperature: this.safeNumber(bin.temperature, 22),
            status: bin.status || 'Active',
            waste_image: this.getWasteTypeImage(bin.waste_type || 'Menager'),
            selected_at: new Date()
        };
    }
    
    updateSelectionUI() {
        const container = document.getElementById('selectedList');
        const countEl = document.getElementById('selectedBinsCount');
        const optimizeBtn = document.getElementById('optimizeRoute');
        const exportBtn = document.getElementById('exportSelection');
        
        const count = this.selectedBins.size;
        
        if (countEl) countEl.textContent = count;
        if (optimizeBtn) optimizeBtn.disabled = count === 0;
        if (exportBtn) exportBtn.disabled = count === 0;
        
        if (count === 0) {
            container.innerHTML = `
                <div class="empty-selection">
                    <i class="fas fa-mouse-pointer"></i>
                    <p>Cliquez sur les poubelles pour les ajouter</p>
                </div>
            `;
            return;
        }
        
        let totalWeight = 0;
        let criticalCount = 0;
        
        this.selectedBins.forEach(bin => {
            totalWeight += bin.estimated_weight_kg;
            if (bin.fill_level >= 90) criticalCount++;
        });
        
        let html = `
            <div class="selection-summary">
                <div class="summary-stat">
                    <i class="fas fa-weight-hanging"></i>
                    <div>
                        <span class="stat-value">${Math.round(totalWeight)} kg</span>
                        <span class="stat-label">Poids total</span>
                    </div>
                </div>
                <div class="summary-stat">
                    <i class="fas fa-exclamation-triangle"></i>
                    <div>
                        <span class="stat-value">${criticalCount}</span>
                        <span class="stat-label">Critiques</span>
                    </div>
                </div>
            </div>
            
            <div class="selected-bins-scroll">
        `;
        
        const bins = Array.from(this.selectedBins.values()).sort((a, b) => b.fill_level - a.fill_level);
        
        bins.forEach(bin => {
            const stateClass = this.getBinStateClass(bin.fill_level);
            const stateIcon = this.getBinStateIcon(bin.fill_level);
            const stateLabel = this.getBinStateLabel(bin.fill_level);
            
            html += `
                <div class="selected-bin-item" data-bin-id="${bin.bin_id}">
                    <div class="selected-bin-header">
                        <div class="bin-id-chip">
                            <i class="fas fa-trash-alt"></i>
                            <span>${bin.bin_id}</span>
                        </div>
                        <button class="btn-remove" onclick="mapOptimizer.toggleBinSelection({bin_id: '${bin.bin_id}'})" title="Retirer">
                            <i class="fas fa-times"></i>
                        </button>
                    </div>
                    
                    <div class="selected-bin-body">
                        <div class="bin-level-bar">
                            <div class="level-fill ${stateClass}" style="width: ${bin.fill_level}%"></div>
                            <span class="level-text">${Math.round(bin.fill_level)}%</span>
                        </div>
                        
                        <div class="bin-info-grid">
                            <div class="info-item-mini">
                                <i class="fas fa-map-marker-alt"></i>
                                <span>${bin.zone_id}</span>
                            </div>
                            <div class="info-item-mini">
                                <i class="fas fa-recycle"></i>
                                <span>${bin.waste_type}</span>
                            </div>
                            <div class="info-item-mini">
                                <i class="fas fa-weight-hanging"></i>
                                <span>${Math.round(bin.estimated_weight_kg)} kg</span>
                            </div>
                            <div class="info-item-mini ${stateClass}">
                                ${stateIcon}
                                <span>${stateLabel}</span>
                            </div>
                        </div>
                    </div>
                </div>
            `;
        });
        
        html += `</div>`;
        container.innerHTML = html;
    }
    
    getBinStateClass(fillLevel) {
        if (fillLevel >= 90) return 'critical';
        if (fillLevel >= 70) return 'warning';
        if (fillLevel >= 50) return 'moderate';
        return 'normal';
    }
    
    getBinStateIcon(fillLevel) {
        if (fillLevel >= 90) return '<i class="fas fa-exclamation-circle"></i>';
        if (fillLevel >= 70) return '<i class="fas fa-exclamation-triangle"></i>';
        return '<i class="fas fa-check-circle"></i>';
    }
    
    getBinStateLabel(fillLevel) {
        if (fillLevel >= 90) return 'Critique';
        if (fillLevel >= 70) return 'Attention';
        if (fillLevel >= 50) return 'Modéré';
        return 'Normal';
    }
    
    // ═══════════════════════════════════════════════════════════
    // BOUTON OPTIMISER - ULTRA CORRIGÉ
    // ═══════════════════════════════════════════════════════════
    
    async optimizeRoute() {
        if (this.selectedBins.size === 0) {
            this.showNotification('Aucune poubelle sélectionnée', 'warning');
            return;
        }
        
        try {
            console.log('🚀 Début optimisation...');
            
            this.showOptimizationModal(true);
            
            const binIds = Array.from(this.selectedBins.keys());
            console.log('📤 Envoi requête API:', binIds);
            
            const response = await fetch(`${this.config.API_URL}/api/optimize-route`, {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json',
                    'Accept': 'application/json'
                },
                body: JSON.stringify({ bin_ids: binIds })
            });
            
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}: ${response.statusText}`);
            }
            
            const result = await response.json();
            console.log('📥 Résultat API:', result);
            
            if (!result.success) {
                throw new Error(result.error || 'Erreur optimisation');
            }
            
            this.optimizationResult = result;
            
            await this.calculateRouteDetails(result.route);
            this.displayOptimizationResults();
            this.drawRouteOnMap(result.route);
            
            // NOUVEAU: Lancer animation automatique
            setTimeout(() => this.startRouteAnimation(), 500);
            
            console.log('✅ Optimisation terminée avec succès');
            
        } catch (error) {
            console.error('❌ Erreur optimisation:', error);
            this.showNotification(`Erreur: ${error.message}`, 'error');
            this.closeOptimizationModal();
        }
    }
    
    async calculateRouteDetails(orderedBinIds) {
        console.log('📊 Calcul détails de route...');
        
        this.routeDetails = [];
        
        let currentLat = this.config.DEPOT_LOCATION.lat;
        let currentLon = this.config.DEPOT_LOCATION.lon;
        let cumulativeTime = 0;
        let cumulativeDistance = 0;
        
        this.routeDetails.push({
            step: 0,
            type: 'depot',
            name: this.config.DEPOT_LOCATION.name,
            latitude: currentLat,
            longitude: currentLon,
            time_from_start: 0,
            distance_from_previous: 0,
            cumulative_distance: 0,
            duration_from_previous: 0
        });
        
        for (let i = 0; i < orderedBinIds.length; i++) {
            const bin = this.selectedBins.get(orderedBinIds[i]);
            if (!bin) continue;
            
            const distance = this.haversineDistance(
                currentLat, currentLon,
                bin.latitude, bin.longitude
            );
            
            cumulativeDistance += distance;
            const travelTime = (distance / this.config.AVG_SPEED_KMH) * 60;
            cumulativeTime += travelTime;
            
            this.routeDetails.push({
                step: i + 1,
                type: 'collection',
                bin_id: bin.bin_id,
                name: `Collecte ${bin.bin_id}`,
                zone: bin.zone_id,
                waste_type: bin.waste_type,
                fill_level: bin.fill_level,
                weight_kg: bin.estimated_weight_kg,
                latitude: bin.latitude,
                longitude: bin.longitude,
                waste_image: bin.waste_image,
                time_from_start: Math.round(cumulativeTime),
                distance_from_previous: distance,
                cumulative_distance: cumulativeDistance,
                duration_from_previous: Math.round(travelTime),
                stop_duration: this.config.STOP_TIME_MIN
            });
            
            cumulativeTime += this.config.STOP_TIME_MIN;
            currentLat = bin.latitude;
            currentLon = bin.longitude;
        }
        
        const returnDistance = this.haversineDistance(
            currentLat, currentLon,
            this.config.DEPOT_LOCATION.lat, this.config.DEPOT_LOCATION.lon
        );
        
        cumulativeDistance += returnDistance;
        const returnTime = (returnDistance / this.config.AVG_SPEED_KMH) * 60;
        cumulativeTime += returnTime;
        
        this.routeDetails.push({
            step: orderedBinIds.length + 1,
            type: 'return',
            name: 'Retour au dépôt',
            latitude: this.config.DEPOT_LOCATION.lat,
            longitude: this.config.DEPOT_LOCATION.lon,
            time_from_start: Math.round(cumulativeTime),
            distance_from_previous: returnDistance,
            cumulative_distance: cumulativeDistance,
            duration_from_previous: Math.round(returnTime)
        });
        
        console.log(`✅ ${this.routeDetails.length} étapes calculées`);
    }
    
    displayOptimizationResults() {
        console.log('🎨 Affichage résultats...');
        
        const result = this.optimizationResult;
        const details = this.routeDetails;
        
        const totalDuration = details[details.length - 1].time_from_start;
        const hours = Math.floor(totalDuration / 60);
        const minutes = totalDuration % 60;
        
        let html = `
            <div class="optimization-results">
                <div class="result-header">
                    <div class="result-icon">
                        <i class="fas fa-route"></i>
                    </div>
                    <div class="result-title">
                        <h3>Tournée Optimisée</h3>
                        <p>${result.bins_count} poubelles • ${result.distance_km} km • ${hours}h${minutes}min</p>
                    </div>
                </div>
                
                <div class="result-metrics">
                    <div class="metric-card">
                        <i class="fas fa-road"></i>
                        <div>
                            <span class="metric-value">${result.distance_km}</span>
                            <span class="metric-label">Distance (km)</span>
                        </div>
                    </div>
                    <div class="metric-card">
                        <i class="fas fa-clock"></i>
                        <div>
                            <span class="metric-value">${hours}h${minutes}min</span>
                            <span class="metric-label">Durée totale</span>
                        </div>
                    </div>
                    <div class="metric-card">
                        <i class="fas fa-euro-sign"></i>
                        <div>
                            <span class="metric-value">${result.cost}€</span>
                            <span class="metric-label">Coût estimé</span>
                        </div>
                    </div>
                    <div class="metric-card">
                        <i class="fas fa-leaf"></i>
                        <div>
                            <span class="metric-value">${result.co2}</span>
                            <span class="metric-label">CO₂ (kg)</span>
                        </div>
                    </div>
                </div>
                
                <div class="route-timeline">
                    
        `;
        
        details.forEach((step, index) => {
            const timeH = Math.floor(step.time_from_start / 60);
            const timeM = step.time_from_start % 60;
            const timeStr = `+${timeH}h${timeM}min`;
            
            if (step.type === 'depot') {
                html += `
                    <div class="timeline-step depot-step" data-step="${index}">
                        <div class="step-marker">
                            <i class="fas fa-warehouse"></i>
                        </div>
                        <div class="step-content">
                            <div class="step-header">
                                <strong>🏭 Départ du dépôt</strong>
                                <span class="step-time">Début</span>
                            </div>
                            <p class="step-location">${step.name}</p>
                        </div>
                    </div>
                `;
            } else if (step.type === 'collection') {
                html += `
                    <div class="timeline-step collection-step" data-step="${index}">
                        <div class="step-marker">${index}</div>
                        <div class="step-content">
                            <div class="step-header">
                                <div>
                                    <strong>${step.bin_id}</strong>
                                    <span class="step-badge">${step.zone}</span>
                                </div>
                                <span class="step-time">${timeStr}</span>
                            </div>
                            
                            <div class="step-details">
                                <div class="step-image">
                                    <img src="${this.config.IMAGES_PATH}${step.waste_image}" 
                                         alt="${step.waste_type}"
                                         onerror="this.src='${this.config.IMAGES_PATH}simple.jpeg'">
                                    <span class="image-label">${step.waste_type}</span>
                                </div>
                                
                                <div class="step-info">
                                    <div class="info-row">
                                        <i class="fas fa-fill-drip"></i>
                                        <span>Remplissage: <strong>${Math.round(step.fill_level)}%</strong></span>
                                    </div>
                                    <div class="info-row">
                                        <i class="fas fa-weight-hanging"></i>
                                        <span>Poids: <strong>${Math.round(step.weight_kg)} kg</strong></span>
                                    </div>
                                    <div class="info-row">
                                        <i class="fas fa-route"></i>
                                        <span>Distance: <strong>${step.distance_from_previous.toFixed(2)} km</strong></span>
                                    </div>
                                    <div class="info-row">
                                        <i class="fas fa-hourglass-half"></i>
                                        <span>Trajet: <strong>${step.duration_from_previous} min</strong> + Arrêt: <strong>${step.stop_duration} min</strong></span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                `;
            } else if (step.type === 'return') {
                html += `
                    <div class="timeline-step return-step" data-step="${index}">
                        <div class="step-marker">
                            <i class="fas fa-warehouse"></i>
                        </div>
                        <div class="step-content">
                            <div class="step-header">
                                <strong>🏁 Retour au dépôt</strong>
                                <span class="step-time">${timeStr}</span>
                            </div>
                            <p class="step-location">
                                <i class="fas fa-route"></i> ${step.distance_from_previous.toFixed(2)} km • 
                                ${step.duration_from_previous} min
                            </p>
                        </div>
                    </div>
                `;
            }
        });
        
        html += `
                </div>
                
                <div class="result-actions">
                    <button class="btn-secondary" onclick="mapOptimizer.closeOptimizationModal()">
                        <i class="fas fa-times"></i> Fermer
                    </button>
                    <button class="btn-primary" onclick="mapOptimizer.exportToPDF()">
                        <i class="fas fa-file-pdf"></i> Exporter en PDF
                    </button>
                </div>
            </div>
        `;
        
        document.getElementById('optimizationResults').innerHTML = html;
        console.log('✅ Résultats affichés');
    }
    
    // ═══════════════════════════════════════════════════════════
    // VISUALISATION SUR LA CARTE - ULTRA CORRIGÉ
    // ═══════════════════════════════════════════════════════════
    
    drawRouteOnMap(orderedBinIds) {
        // CORRECTION CRITIQUE: Vérifier Leaflet et carte
        if (typeof L === 'undefined') {
            console.warn('⚠️ Leaflet non chargé');
            return;
        }
        
        if (!window.map || typeof window.map.removeLayer !== 'function') {
            console.warn('⚠️ Carte non disponible ou invalide');
            return;
        }
        
        console.log('🗺️ Dessin de la route sur la carte...');
        
        this.clearRouteFromMap();
        
        const coords = [];
        coords.push([this.config.DEPOT_LOCATION.lat, this.config.DEPOT_LOCATION.lon]);
        
        orderedBinIds.forEach(binId => {
            const bin = this.selectedBins.get(binId);
            if (bin && bin.latitude && bin.longitude) {
                const lat = parseFloat(bin.latitude);
                const lon = parseFloat(bin.longitude);
                if (!isNaN(lat) && !isNaN(lon)) {
                    coords.push([lat, lon]);
                }
            }
        });
        
        coords.push([this.config.DEPOT_LOCATION.lat, this.config.DEPOT_LOCATION.lon]);
        
        if (coords.length < 2) {
            console.warn('⚠️ Pas assez de coordonnées valides');
            return;
        }
        
        try {
            this.routePolyline = L.polyline(coords, {
                color: '#4CAF50',
                weight: 4,
                opacity: 0.8,
                dashArray: '10, 5'
            });
            
            // CORRECTION: Vérifier que addTo existe
            if (typeof this.routePolyline.addTo === 'function') {
                this.routePolyline.addTo(window.map);
            }
            
            orderedBinIds.forEach((binId, index) => {
                const bin = this.selectedBins.get(binId);
                if (bin && bin.latitude && bin.longitude) {
                    const lat = parseFloat(bin.latitude);
                    const lon = parseFloat(bin.longitude);
                    
                    if (!isNaN(lat) && !isNaN(lon)) {
                        const marker = L.marker([lat, lon], {
                            icon: L.divIcon({
                                className: 'route-number-marker',
                                html: `<div class="route-number">${index + 1}</div>`,
                                iconSize: [30, 30]
                            })
                        });
                        
                        if (typeof marker.addTo === 'function') {
                            marker.addTo(window.map);
                            this.routeMarkers.push(marker);
                        }
                    }
                }
            });
            
            if (this.routePolyline && typeof this.routePolyline.getBounds === 'function') {
                window.map.fitBounds(this.routePolyline.getBounds(), { padding: [50, 50] });
            }
            
            console.log('✅ Route affichée sur la carte');
            
        } catch (error) {
            console.error('❌ Erreur dessin route:', error);
            this.showNotification('Erreur affichage route sur carte', 'error');
        }
    }
    
    clearRouteFromMap() {
        // CORRECTION CRITIQUE: Vérifier que map existe et a removeLayer
        if (!window.map || typeof window.map.removeLayer !== 'function') {
            console.warn('⚠️ Carte non disponible pour nettoyage');
            this.routePolyline = null;
            this.routeMarkers = [];
            return;
        }
        
        if (this.routePolyline) {
            try {
                window.map.removeLayer(this.routePolyline);
            } catch (e) {
                console.warn('Erreur suppression polyline:', e);
            }
            this.routePolyline = null;
        }
        
        this.routeMarkers.forEach(marker => {
            try {
                window.map.removeLayer(marker);
            } catch (e) {
                console.warn('Erreur suppression marker:', e);
            }
        });
        this.routeMarkers = [];
        
        // Nettoyer animation
        if (this.animationMarker) {
            try {
                window.map.removeLayer(this.animationMarker);
            } catch (e) {
                console.warn('Erreur suppression animation:', e);
            }
            this.animationMarker = null;
        }
        
        if (this.animationInterval) {
            clearInterval(this.animationInterval);
            this.animationInterval = null;
        }
    }
    
    // ═══════════════════════════════════════════════════════════
    // ANIMATION AUTOMATIQUE DE LA ROUTE
    // ═══════════════════════════════════════════════════════════
    
    startRouteAnimation() {
        if (!window.map || !this.routeDetails || this.routeDetails.length < 2) {
            console.warn('⚠️ Animation impossible');
            return;
        }
        
        console.log('🎬 Démarrage animation route...');
        
        // Nettoyer ancienne animation
        if (this.animationMarker) {
            try {
                window.map.removeLayer(this.animationMarker);
            } catch (e) {}
        }
        if (this.animationInterval) {
            clearInterval(this.animationInterval);
        }
        
        // Créer marqueur animé (camion)
        this.animationMarker = L.marker(
            [this.routeDetails[0].latitude, this.routeDetails[0].longitude],
            {
                icon: L.divIcon({
                    className: 'animated-truck-marker',
                    html: '<div class="truck-icon">🚛</div>',
                    iconSize: [40, 40]
                })
            }
        );
        
        try {
            this.animationMarker.addTo(window.map);
        } catch (e) {
            console.error('Erreur ajout marker animation:', e);
            return;
        }
        
        let currentStep = 0;
        
        this.animationInterval = setInterval(() => {
            if (currentStep >= this.routeDetails.length) {
                clearInterval(this.animationInterval);
                this.animationInterval = null;
                console.log('✅ Animation terminée');
                
                // Retirer highlight
                document.querySelectorAll('.timeline-step').forEach(el => {
                    el.classList.remove('active-step');
                });
                
                return;
            }
            
            const step = this.routeDetails[currentStep];
            
            // Déplacer le camion
            if (this.animationMarker && step.latitude && step.longitude) {
                this.animationMarker.setLatLng([step.latitude, step.longitude]);
                
                // Centrer la carte
                window.map.panTo([step.latitude, step.longitude], {
                    animate: true,
                    duration: 1
                });
            }
            
            // Highlight l'étape dans la timeline
            document.querySelectorAll('.timeline-step').forEach(el => {
                el.classList.remove('active-step');
            });
            
            const stepEl = document.querySelector(`.timeline-step[data-step="${currentStep}"]`);
            if (stepEl) {
                stepEl.classList.add('active-step');
                stepEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
            
            currentStep++;
        }, 2000); // Changement toutes les 2 secondes
    }
    
    // ═══════════════════════════════════════════════════════════
    // BOUTON EXPORTER PDF - CORRIGÉ
    // ═══════════════════════════════════════════════════════════
    
    async exportToPDF() {
        if (!this.optimizationResult || !this.routeDetails.length) {
            this.showNotification('Aucune tournée à exporter', 'warning');
            return;
        }
        
        try {
            console.log('📄 Début export PDF...');
            this.showNotification('Génération du PDF...', 'info');
            
            const exportData = {
                route_details: this.routeDetails,
                truck_info: {
                    truck_id: 'TRUCK-01',
                    type: 'Diesel',
                    max_capacity_kg: 5000,
                    registration: 'AB-123-CD'
                }
            };
            
            console.log('📤 Envoi PDF...');
            
            const response = await fetch(`${this.config.API_URL}/api/export/pdf`, {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(exportData)
            });
            
            if (!response.ok) {
                const errorData = await response.json();
                console.error('❌ Erreur serveur PDF:', errorData);
                throw new Error(`HTTP ${response.status}: ${JSON.stringify(errorData)}`);
            }
            
            const blob = await response.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `AGID_Tournee_${new Date().toISOString().split('T')[0]}_${new Date().getHours()}h${new Date().getMinutes()}.pdf`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            window.URL.revokeObjectURL(url);
            
            console.log('✅ PDF téléchargé avec succès');
            this.showNotification('PDF téléchargé avec succès', 'success');
            
        } catch (error) {
            console.error('❌ Erreur PDF:', error);
            this.showNotification(`Erreur export PDF: ${error.message}`, 'error');
        }
    }
    
    // ═══════════════════════════════════════════════════════════
    // UTILITAIRES
    // ═══════════════════════════════════════════════════════════
    
    safeNumber(value, defaultValue = 0) {
        const num = parseFloat(value);
        return (!isNaN(num) && isFinite(num)) ? num : defaultValue;
    }
    
    haversineDistance(lat1, lon1, lat2, lon2) {
        const R = 6371;
        const dLat = (lat2 - lat1) * Math.PI / 180;
        const dLon = (lon2 - lon1) * Math.PI / 180;
        const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
                  Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
                  Math.sin(dLon/2) * Math.sin(dLon/2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
        return R * c;
    }
    
    getWasteTypeImage(wasteType) {
        const mapping = {
            'Organique': 'Organique.png',
            'Recyclable': 'Recyclable.jpeg',
            'Non-recyclable': 'Non-recyclable.jpg',
            'Verre': 'Verre.jpg',
            'Plastique': 'Plastique.jpeg',
            'Menager': 'simple.jpeg',
            'Composite': 'composites.jpeg',
            'Papier': 'papier.jpeg',
            'Carton': 'multi.png',
            'Metal': 'mono.png'
        };
        return mapping[wasteType] || 'simple.jpeg';
    }
    
    showOptimizationModal(loading = false) {
        const modal = document.getElementById('optimizationModal');
        if (modal) {
            modal.classList.add('show');
            if (loading) {
                document.getElementById('optimizationResults').innerHTML = `
                    <div class="loading-state">
                        <i class="fas fa-spinner fa-spin"></i>
                        <p>Calcul de la tournée optimale...</p>
                    </div>
                `;
            }
        }
    }
    
    closeOptimizationModal() {
        const modal = document.getElementById('optimizationModal');
        if (modal) {
            modal.classList.remove('show');
        }
        this.clearRouteFromMap();
    }
    
    updateMapMarkers() {
        if (typeof updateBinMarkers === 'function') {
            updateBinMarkers();
        }
    }
    
    showNotification(message, type = 'info') {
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
        
        document.body.appendChild(notification);
        
        setTimeout(() => {
            notification.classList.remove('show');
            setTimeout(() => notification.remove(), 300);
        }, 3000);
    }
}

// ═══════════════════════════════════════════════════════════
// INITIALISATION GLOBALE
// ═══════════════════════════════════════════════════════════

window.mapOptimizer = new MapOptimizer();

document.addEventListener('DOMContentLoaded', () => {
    const optimizeBtn = document.getElementById('optimizeRoute');
    const exportBtn = document.getElementById('exportSelection');
    const clearBtn = document.getElementById('clearSelection');
    const closeModalBtn = document.getElementById('closeOptimizationModal');
    
    if (optimizeBtn) {
        optimizeBtn.addEventListener('click', () => {
            window.mapOptimizer.optimizeRoute();
        });
    }
    
    if (exportBtn) {
        exportBtn.addEventListener('click', () => {
            window.mapOptimizer.exportToPDF();
        });
    }
    
    if (clearBtn) {
        clearBtn.addEventListener('click', () => {
            window.mapOptimizer.selectedBins.clear();
            window.mapOptimizer.updateSelectionUI();
            window.mapOptimizer.updateMapMarkers();
            window.mapOptimizer.showNotification('Sélection vidée', 'info');
        });
    }
    
    if (closeModalBtn) {
        closeModalBtn.addEventListener('click', () => {
            window.mapOptimizer.closeOptimizationModal();
        });
    }
    
    console.log('✅ Event listeners configurés');
});

console.log('✅ MapOptimizer v4.0 chargé et prêt (ULTRA CORRIGÉ + ANIMATION)');