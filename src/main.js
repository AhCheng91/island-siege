import './ui/style.css'
import {Game} from './game/game.js'

const game=new Game(document.querySelector('#sea'),document.querySelector('#ui'),
  new URLSearchParams(location.search).get('capture')==='1')
window.__siege=game.api()
