import type { Theme } from 'vitepress'
import DefaultTheme from 'vitepress/theme'
import ConfigWizard from './components/ConfigWizard.vue'
import CveFilter from './components/CveFilter.vue'
import SvgEmail from './components/SvgEmail.vue'
import Layout from './Layout.vue'
import './custom.css'

export default {
  extends: DefaultTheme,
  Layout,
  enhanceApp({ app }) {
    app.component('ConfigWizard', ConfigWizard)
    app.component('CveFilter', CveFilter)
    app.component('SvgEmail', SvgEmail)
  }
} satisfies Theme
