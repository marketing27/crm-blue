import { Module } from '@nestjs/common';
import { createObserveModule } from '@nestjs/observe';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { TenantsModule } from './tenants/tenants.module.js';
import { RolesModule } from './roles/roles.module.js';
import { UsersModule } from './users/users.module.js';
import { AuthModule } from './auth/auth.module.js';
import { ApiKeysModule } from './api-keys/api-keys.module.js';
import { LeadsModule } from './leads/leads.module.js';
import { StagesModule } from './stages/stages.module.js';
import { ComercialModule } from './comercial/comercial.module.js';
import { GestionesModule } from './gestiones/gestiones.module.js';
import { InteraccionesModule } from './interacciones/interacciones.module.js';
import { VentasModule } from './ventas/ventas.module.js';
import { IndicadoresModule } from './indicadores/indicadores.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    // Distributed tracing, auto-correlated logs, request/job metrics, error
    // telemetry, alarms, and more — out of the box. Sign up at https://observe.nestjs.com,
    // then run `npx @nestjs/observe link` to write your key pair into .env.
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'crm-blue',
    }),
    TenantsModule,
    RolesModule,
    UsersModule,
    AuthModule,
    ApiKeysModule,
    LeadsModule,
    StagesModule,
    ComercialModule,
    GestionesModule,
    InteraccionesModule,
    VentasModule,
    IndicadoresModule
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
