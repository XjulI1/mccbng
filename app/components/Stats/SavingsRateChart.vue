<template>
  <div
    ref="chartEl"
    class="savings-rate__chart"
  />
</template>

<script setup lang="ts">
  import { ref, watch, onMounted } from 'vue'
  import Highcharts from 'highcharts'

  const props = defineProps<{
    rates:(number | null)[]
    // Taux de l'année sur les mois complets, null si aucun
    annualRate: number | null
  }>()

  const chartEl = ref<HTMLElement | null>(null)
  const months = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc']

  const buildChart = () => {
    if (!chartEl.value) return
    Highcharts.chart(chartEl.value, {
      chart: { type: 'line' },
      credits: { enabled: false },
      title: { text: undefined },
      xAxis: { categories: months },
      yAxis: {
        title: { text: '%' },
        plotLines: props.annualRate !== null
          ? [{
            value: props.annualRate,
            color: '#888',
            dashStyle: 'Dash',
            width: 2,
            label: { text: `Taux de l'année : ${props.annualRate.toLocaleString('fr-FR')} %` }
          }]
          : []
      },
      tooltip: { valueDecimals: 2, valueSuffix: ' %' },
      legend: { enabled: false },
      series: [
        {
          type: 'line',
          name: "Taux d'épargne",
          data: props.rates ?? [],
          marker: { enabled: true }
        }
      ]
    } as Highcharts.Options)
  }

  watch(() => [props.rates, props.annualRate], buildChart, { deep: true })
  onMounted(buildChart)
</script>

<style scoped>
  .savings-rate__chart {
    width: 100%;
    height: 280px;
  }
</style>
