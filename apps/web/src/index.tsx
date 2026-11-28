/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* @refresh reload */
// First of all: the licence lock's keyboard guard must be on the window before any other listener.
import './lib/license-guard'
import { render } from 'solid-js/web'
import './index.css'
import App from './app'
import { initAnalytics } from './lib/analytics'
import { applyStoredAppearance } from './lib/appearance'
import { restoreLastRoute } from './lib/persist-route'

document.addEventListener('contextmenu', (e) => e.preventDefault())

if (window.desktop) {
  document.documentElement.dataset.platform = window.desktop.platform;
  if (window.desktop.platform === 'win32' || window.desktop.platform === 'linux') document.documentElement.dataset.titlebar = '';

  const origRequest = FileSystemHandle.prototype.requestPermission;
  FileSystemHandle.prototype.queryPermission = async function (desc) {
    try {
      return await origRequest.call(this, desc);
    } catch {
      return 'prompt';
    }
  };

  restoreLastRoute();
}

applyStoredAppearance()
initAnalytics()

const root = document.getElementById('root')

render(() => <App />, root!)
