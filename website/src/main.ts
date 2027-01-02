import { createApp } from 'vue'
import {
  createRouter,
  createWebHistory,
  createWebHashHistory,
  type RouteRecordRaw,
} from 'vue-router'
import App from './App.vue'
import '../../skills/design-systems/sao-motion-lab-web/assets/motion-lab-tokens.css'
import './site.css'

const routes = [
  ['home', '/'],
  ['skills', '/skills'],
  ['skill', '/skills/:id'],
  ['workflows', '/workflows'],
  ['workflow', '/workflows/:id'],
  ['showcases', '/showcases'],
  ['compare', '/showcases/:study/compare/:a/:b'],
  ['study', '/showcases/:study/:a?'],
  ...(import.meta.env.DEV
    ? [
        ['stories', '/stories'],
        ['series', '/stories/:series'],
        ['episode', '/stories/:series/:episode'],
      ]
    : []),
  ['missing', '/:pathMatch(.*)*'],
]
// Night Heron used to have its own study.
const heron = '/showcases/night-heron'
const evo = '/showcases/evo-x/'
const moved: RouteRecordRaw[] = [
  {
    path: heron + '/compare/:a/:b',
    redirect: ({ params }) => evo + 'compare/heron-' + params.a + '/heron-' + params.b,
  },
  { path: heron + '/:a?', redirect: ({ params }) => evo + 'heron-' + (params.a || 'v2') },
  // Google Flow is now an option inside the one skate short workflow.
  { path: '/workflows/google-flow-short-production', redirect: '/workflows/skate-short-production' },
]
const router = createRouter({
  history: location.protocol === 'file:' ? createWebHashHistory() : createWebHistory(),
  routes: [...moved, ...routes.map(([name, path]) => ({ name, path, component: App }))],
  scrollBehavior(to, from, saved) {
    if (saved) return saved
    const inside = [to.name, from.name].every((n) => n === 'study' || n === 'compare')
    if (to.path === from.path || (inside && to.params.study === from.params.study))
      return false
    return { top: 0 }
  },
})
const app = createApp(App).use(router)
router.isReady().then(() => app.mount('#app'))
