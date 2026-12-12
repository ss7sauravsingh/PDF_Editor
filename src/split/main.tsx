import PdfPages from './PdfPages'
import { mountPage } from '../site/mountPage'
import '@fontsource-variable/inter'
import '../theme.css'
import '../site/styles.css'
import '../site/pdf-tool.css'
import './styles.css'

const tool = document.documentElement.dataset.tool === 'remove-pdf-pages' ? 'remove-pdf-pages' : 'split-pdf'
mountPage(<PdfPages tool={tool} />)
