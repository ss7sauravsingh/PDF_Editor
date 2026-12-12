import UtilityPage from './UtilityPage'
import { mountPage } from '../site/mountPage'
import { utilities, type Utility } from './catalog'
import '@fontsource-variable/inter'
import '../theme.css'
import '../site/styles.css'
import '../site/pdf-tool.css'
import './styles.css'

const utility = document.documentElement.dataset.utility
if (utility && Object.hasOwn(utilities, utility)) mountPage(<UtilityPage utility={utility as Utility} />)
