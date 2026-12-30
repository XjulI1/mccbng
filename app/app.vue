<template>
  <div
    id="app"
    class="root-app"
    :class="{ 'is-login-page': route.name === 'Login' }"
  >
    <account-header :class="{ 'is-login-page': route.name === 'Login' }" />
    <div class="container-flex">
      <div
        v-touch:swipe.left="closeAccountList"
        class="left-panel"
        :class="{
          'mask-panel': !displayAccountList,
          'is-login-page': route.name === 'Login',
        }"
      >
        <CompteList />
      </div>
      <div
        v-touch:swipe.right="openAccountList"
        class="right-panel"
        :class="{
          'mask-panel': displayAccountList,
          'login-page': route.name === 'Login',
        }"
      >
        <NuxtPage />
      </div>
    </div>
    <div
      v-if="route.name !== 'Login'"
      class="bottom-dock"
    >
      <NavBar :minimized="dockMinimized" />
      <FabMenu :minimized="dockMinimized" />
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed, watch } from 'vue'
  import { useHead, useRoute } from '#imports'
  import { NuxtPage } from '#components'
  import { pwaInfo } from 'virtual:pwa-info'
  import { useDisplayStore } from '@/stores/display'
  import { useGlobalTheme } from '@/composables/useTheme'
  import { useGlobalDebugTools } from '@/composables/useDebugTools'
  import { useScrollMinimize } from '@/composables/useScrollMinimize'

  import NavBar from '@/components/NavBar.vue'
  import FabMenu from '@/components/FabMenu.vue'
  import CompteList from '@/components/CompteList/index.vue'
  import AccountHeader from '@/components/AccountHeader.vue'

  const route = useRoute()

  // Lien vers le manifest PWA. Le composant <NuxtPwaManifest /> a un setup asynchrone qui fait planter
  // le démontage lors de la redirection initiale vers /login, d'où ce useHead synchrone.
  if (pwaInfo?.webManifest) {
    const { href, useCredentials } = pwaInfo.webManifest
    useHead({
      link: [{ rel: 'manifest', href, ...(useCredentials ? { crossorigin: 'use-credentials' as const } : {}) }]
    })
  }
  const displayStore = useDisplayStore()

  // Initialisation du système de thème
  useGlobalTheme()

  // Initialisation des outils de debug (chargement conditionnel d'Eruda)
  const { initDebugTools } = useGlobalDebugTools()
  initDebugTools()

  const displayAccountList = computed(() => displayStore.account_list)

  // Barre d'onglets repliée en descendant dans la page, dépliée en remontant ou en changeant de page
  const { minimized: dockMinimized, expand: expandDock } = useScrollMinimize()
  watch(() => route.path, expandDock)

  const openAccountList = () => {
    displayStore.toggleAccountList(true)
  }

  const closeAccountList = () => {
    displayStore.toggleAccountList(false)
  }
</script>

<style lang="scss">
html {
  height: 100%;
}

body {
  margin: 0;
  font-family: Avenir, Helvetica, Arial, sans-serif;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  min-height: 100%;
  position: relative;
  color: #2c3e50;
  line-height: 1.5rem;
}

code {
  font-family:
    source-code-pro, Menlo, Monaco, Consolas, "Courier New", monospace;
}

*,
::before,
::after {
  box-sizing: border-box;
}

hr {
  margin-top: 1rem;
  margin-bottom: 1rem;
  border: 0;
  border-top: 1px solid rgba(0, 0, 0, 0.1);
}

.root-app {
  padding-top: $header-height-and-margin;

  &.is-login-page {
    padding-top: 0;
  }

  .container-flex {
    display: flex;
  }

  .right-panel {
    width: 100%;
    min-height: calc(100vh - #{$header-height} - #{$navbar-height-and-margin});
  }

  .right-panel.login-page {
    width: 100%;
  }

  @media all and (min-width: $desktop_BP_min_width) {
    .right-panel {
      width: calc(100% - #{$left-panel-width});
    }
  }
}

.left-panel {
  display: none;

  @media all and (min-width: $desktop_BP_min_width) {
    display: block;
    width: $left-panel-width;
    margin-top: -$header-height-and-margin;

    &.is-login-page {
      display: none;
    }
  }

  @media screen and (max-width: $mobile_BP_max_width) {
    margin-top: 0;
    width: 100%;
    padding-top: calc(#{$header-height-and-margin} + 3px);
    padding-bottom: calc(#{$navbar-height-and-margin} + 5px);
  }
}

.left-panel {
  display: block;
}

.row {
  margin: 0 !important;
  padding: 0 !important;
}

.container {
  margin: 0 !important;
  padding: 0 !important;
}

.app-header.is-login-page {
  display: none !important;
}

.bottom-dock {
  position: fixed;
  bottom: $navbar-margin;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 12px;
  z-index: 100;

  @media screen and (max-width: $mobile_BP_max_width) {
    left: $navbar-margin;
    right: $navbar-margin;
    transform: none;
  }
}

@media screen and (max-width: $mobile_BP_max_width) {
  .left-panel {
    z-index: 2;
    // Panneau opaque sur toute la hauteur, avec son propre défilement, sous l'en-tête et la barre d'onglets
    position: fixed;
    top: 0;
    bottom: 0;
    left: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    background: var(--bg-primary);
    transition: 0.3s;
  }

  .left-panel.mask-panel {
    left: -100%;
  }

  .right-panel.mask-panel {
    height: 100vh;
    overflow-y: hidden;
  }
}
</style>
