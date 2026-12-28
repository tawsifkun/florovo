import '../style.css'
import './style.css'
import { render } from 'preact'
import { takeKeyFromAddress } from '../ui/store'
import { App } from './app'
import { startTownLang } from './lang'

takeKeyFromAddress()
void startTownLang().then(() => {
  const root = document.getElementById('app')!
  root.replaceChildren()
  render(<App />, root)
})
