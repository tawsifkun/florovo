import './style.css'
import { render } from 'preact'
import { App } from './app'
import { takeKeyFromAddress } from './ui/store'

takeKeyFromAddress()
render(<App />, document.getElementById('app')!)
