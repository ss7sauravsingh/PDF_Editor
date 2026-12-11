import { createRoot } from 'react-dom/client'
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
import './font-faces.css'
import './theme.css'
import './styles.css'

const launch = getEditorLaunch(location.search)
if (launch === 'remove' || launch === 'reorder' || launch === 'photos') {
  location.replace(new URL(editorUrl(launch), new URL('../', location.href)))
} else {
  createRoot(document.getElementById('root')!).render(<App />)
}
