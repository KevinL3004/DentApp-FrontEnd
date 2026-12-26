import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { authInterceptor } from './core/auth/auth.interceptor';
import { portalInterceptor } from './core/portal/portal.interceptor';
import { timeoutInterceptor } from './core/http/timeout.interceptor';
import { AppConfigService } from './core/config/app-config.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideHttpClient(withInterceptors([authInterceptor, portalInterceptor, timeoutInterceptor])),
    // Carga public/config.json antes de arrancar; load() nunca lanza.
    provideAppInitializer(() => inject(AppConfigService).load()),
  ],
};
