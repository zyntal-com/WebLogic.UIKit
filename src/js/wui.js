/**
 * Starts WebLogic.UIKit: finds [data-wui="name"] elements, now and whenever the page changes, and loads what they need.
 * Exports nothing: the page loads this file with a fingerprint in its address, so importing it would load it twice.
 * Everything shared lives in shared/.
 */
import { start } from './shared/registry.js';
import { api } from './shared/api.js';
import './shared/weblogic.js';
import { start as live } from './shared/live.js';
import { markCurrent } from './shared/current.js';
import { start as messages } from './shared/messages.js';
import { start as colors } from './shared/colors.js';
import { start as send } from './shared/send.js';

globalThis.wui = api;
markCurrent(); // before the menus start: the way to where we are is open
start(document);
live();
send();
messages();
colors();
document.dispatchEvent(new CustomEvent('wui:ready', { detail: api }));
