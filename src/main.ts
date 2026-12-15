import { enableProdMode, provideZoneChangeDetection } from '@angular/core';
import { platformBrowser } from '@angular/platform-browser';

import { AppModule } from './app/app.module';
import { environment } from './environments/environment';
import { enableDevToolsGuard } from './app/devtools-guard';

if (environment.production) {
  enableProdMode();
}

if (environment.blockDevTools) {
  enableDevToolsGuard();
}

platformBrowser().bootstrapModule(AppModule, {
  applicationProviders: [provideZoneChangeDetection()],
})
  .catch(err => console.error(err));
