import './style.css'
import { render } from 'preact'
import { App } from './app'
import { startLang } from './lang'
import { takeKeyFromAddress } from './ui/store'

takeKeyFromAddress()
void startLang().then(() => render(<App />, document.getElementById('app')!))
