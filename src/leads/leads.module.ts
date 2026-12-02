import { Module } from '@nestjs/common';
import { ApiKeysModule } from '../api-keys/api-keys.module.js';
import { ComercialModule } from '../comercial/comercial.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { StagesModule } from '../stages/stages.module.js';
import { UsersModule } from '../users/users.module.js';
import { LeadsController } from './leads.controller.js';
import { LeadsService } from './leads.service.js';

@Module({
  imports: [
    PrismaModule,
    ApiKeysModule,
    StagesModule,
    ComercialModule,
    UsersModule,
  ],
  controllers: [LeadsController],
  providers: [LeadsService],
  exports: [LeadsService],
})
export class LeadsModule {}