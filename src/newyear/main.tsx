import '../style.css'
import { render } from 'preact'
import { startTownLang } from './lang'

void startTownLang().then(() => render(<p>New Year</p>, document.getElementById('app')!))
