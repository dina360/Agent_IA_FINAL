/**
 * MODULE CHARTS - Graphiques corrigés
 */

class ChartsManager {
    constructor() {
        this.fillLevelChart = null;
        this.trendChart = null;
        this.chartColors = {
            primary: '#2196F3',
            success: '#4CAF50',
            warning: '#FF9800',
            danger: '#F44336',
            info: '#00BCD4'
        };
    }

    initialize() {
        this.initFillLevelChart();
        this.initTrendChart();
        console.log('✅ Graphiques initialisés');
    }

    initFillLevelChart() {
        const ctx = document.getElementById('fillLevelChart');
        if (!ctx) return;

        this.fillLevelChart = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: ['0-30%', '30-60%', '60-90%', '90-100%'],
                datasets: [{
                    label: 'Nombre de poubelles',
                    data: [0, 0, 0, 0],
                    backgroundColor: [
                        this.chartColors.success,
                        this.chartColors.info,
                        this.chartColors.warning,
                        this.chartColors.danger
                    ],
                    borderWidth: 2,
                    borderColor: '#0f3460'
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: true,
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: {
                            color: '#b0bec5',
                            padding: 15,
                            font: {size: 12}
                        }
                    },
                    tooltip: {
                        backgroundColor: 'rgba(15, 52, 96, 0.9)',
                        titleColor: '#fff',
                        bodyColor: '#b0bec5',
                        borderColor: '#2196F3',
                        borderWidth: 1,
                        padding: 12,
                        displayColors: true,
                        callbacks: {
                            label: function(context) {
                                const label = context.label || '';
                                const value = context.parsed || 0;
                                const total = context.dataset.data.reduce((a, b) => a + b, 0);
                                const percentage = total > 0 ? ((value / total) * 100).toFixed(1) : 0;
                                return `${label}: ${value} poubelles (${percentage}%)`;
                            }
                        }
                    }
                }
            }
        });
    }

    /**
     * GRAPHIQUE 7 JOURS - CORRIGÉ
     */
    initTrendChart() {
        const ctx = document.getElementById('trendChart');
        if (!ctx) return;

        this.trendChart = new Chart(ctx, {
            type: 'line',
            data: {
                labels: [],
                datasets: [{
                    label: 'Niveau moyen de remplissage (%)',
                    data: [],
                    borderColor: this.chartColors.primary,
                    backgroundColor: 'rgba(33, 150, 243, 0.1)',
                    borderWidth: 3,
                    tension: 0.4,
                    fill: true,
                    pointBackgroundColor: this.chartColors.primary,
                    pointBorderColor: '#fff',
                    pointBorderWidth: 2,
                    pointRadius: 5,
                    pointHoverRadius: 7
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: true,
                plugins: {
                    legend: {
                        display: true,
                        position: 'top',
                        labels: {
                            color: '#b0bec5',
                            padding: 15,
                            font: {size: 12}
                        }
                    },
                    tooltip: {
                        backgroundColor: 'rgba(15, 52, 96, 0.9)',
                        titleColor: '#fff',
                        bodyColor: '#b0bec5',
                        borderColor: '#2196F3',
                        borderWidth: 1,
                        padding: 12,
                        callbacks: {
                            label: function(context) {
                                return `Remplissage: ${context.parsed.y.toFixed(1)}%`;
                            }
                        }
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        max: 100,
                        ticks: {
                            color: '#b0bec5',
                            callback: function(value) {
                                return value + '%';
                            }
                        },
                        grid: {
                            color: 'rgba(255, 255, 255, 0.05)'
                        }
                    },
                    x: {
                        ticks: {
                            color: '#b0bec5'
                        },
                        grid: {
                            color: 'rgba(255, 255, 255, 0.05)'
                        }
                    }
                }
            }
        });
    }

    updateFillLevelChart(distribution) {
        if (!this.fillLevelChart) return;
        const data = [
            distribution['0-30%'] || 0,
            distribution['30-60%'] || 0,
            distribution['60-90%'] || 0,
            distribution['90-100%'] || 0
        ];
        this.fillLevelChart.data.datasets[0].data = data;
        this.fillLevelChart.update('none');
    }

    /**
     * UPDATE TENDANCES - CORRIGÉ POUR FORMAT DATE
     */
    updateTrendChart(trends) {
        if (!this.trendChart || !trends || trends.length === 0) {
            console.warn('⚠️ Pas de données pour graphique tendances');
            return;
        }

        console.log('📊 Mise à jour graphique avec', trends.length, 'points');

        // Extraire et formater dates
        const labels = trends.map(t => {
            try {
                // Gestion multiple formats de date
                let date;
                if (t.date) {
                    // Format string: '2024-01-20' ou '2024-01-20T00:00:00'
                    date = new Date(t.date);
                } else if (t.timestamp) {
                    date = new Date(t.timestamp);
                } else {
                    return 'N/A';
                }
                
                // Vérifier validité
                if (isNaN(date.getTime())) {
                    console.warn('Date invalide:', t.date);
                    return 'N/A';
                }
                
                // Format français court
                return date.toLocaleDateString('fr-FR', { 
                    month: 'short', 
                    day: 'numeric' 
                });
            } catch (e) {
                console.error('Erreur format date:', e, t);
                return 'N/A';
            }
        });

        // Extraire valeurs
        const data = trends.map(t => {
            const value = t.avg_fill_level || t.fill_level || 0;
            return parseFloat(value);
        });

        console.log('📊 Labels:', labels);
        console.log('📊 Data:', data);

        // Mettre à jour
        this.trendChart.data.labels = labels;
        this.trendChart.data.datasets[0].data = data;
        this.trendChart.update('none');
        
        console.log('✅ Graphique 7 jours mis à jour');
    }

    destroy() {
        if (this.fillLevelChart) {
            this.fillLevelChart.destroy();
            this.fillLevelChart = null;
        }
        if (this.trendChart) {
            this.trendChart.destroy();
            this.trendChart = null;
        }
    }

    createCustomChart(canvasId, type, data, options) {
        const ctx = document.getElementById(canvasId);
        if (!ctx) {
            console.warn(`Canvas ${canvasId} non trouvé`);
            return null;
        }
        return new Chart(ctx, {
            type: type,
            data: data,
            options: {
                responsive: true,
                maintainAspectRatio: true,
                ...options
            }
        });
    }
}

window.ChartsManager = ChartsManager;
console.log('✅ Module Charts chargé');