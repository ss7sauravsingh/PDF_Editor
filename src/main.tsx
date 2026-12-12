import '@fontsource-variable/inter'
import '@fontsource-variable/inter/wght-italic.css'
import '@fontsource-variable/roboto'
import '@fontsource-variable/roboto/wght-italic.css'
import '@fontsource-variable/noto-sans'
import '@fontsource-variable/noto-sans/wght-italic.css'
import '@fontsource-variable/noto-serif'
import '@fontsource-variable/noto-serif/wght-italic.css'
import '@fontsource/noto-sans-devanagari/400.css'
import '@fontsource/noto-sans-devanagari/700.css'
import App from './App'
import { editorUrl, getEditorLaunch } from './editorLaunch'
import { mountPage } from './site/mountPage'
import './font-faces.css'
import './theme.css'
import './styles.css'

const launch = getEditorLaunch(location.search, document.documentElement.dataset.tool)
if (launch === 'remove' || launch === 'reorder' || launch === 'photos') {
  location.replace(new URL(editorUrl(launch), new URL('../', location.href)))
} else {
  mountPage(<App launch={launch} />, !launch)
}
