import { createApp } from 'vue'
import { createRouter, createWebHistory, createWebHashHistory } from 'vue-router'
import App from './App.vue'
import '../../skills/design-systems/sao-motion-lab-web/assets/motion-lab-tokens.css'
import './site.css'

const routes = [
  ['home', '/'],
  ['skills', '/skills'],
  ['skill', '/skills/:id'],
  ['workflows', '/workflows'],
  ['workflow', '/workflows/:id'],
  ['compare', '/showcases/evo-x/compare/:a/:b'],
  ['sample', '/showcases/night-heron'],
  ['study', '/showcases/evo-x/:a?'],
  ['missing', '/:pathMatch(.*)*'],
]
const router = createRouter({
  history: location.protocol === 'file:' ? createWebHashHistory() : createWebHistory(),
  routes: routes.map(([name, path]) => ({ name, path, component: App })),
  scrollBehavior(to, from, saved) {
    if (saved) return saved
    if (to.path === from.path || [to.name, from.name].every((n) => n === 'study' || n === 'compare'))
      return false
    return { top: 0 }
  },
})
const app = createApp(App).use(router)
router.isReady().then(() => app.mount('#app'))
