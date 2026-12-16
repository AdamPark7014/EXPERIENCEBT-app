import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { InventoryModule } from '../inventory/inventory.module';
import { OrdersModule } from '../orders/orders.module';
import { PrismaModule } from '../prisma/prisma.module';
import { CompsController } from './comps.controller';
import { CompsService } from './comps.service';

@Module({
  imports: [PrismaModule, AuthModule, InventoryModule, OrdersModule],
  controllers: [CompsController],
  providers: [CompsService],
})
export class CompsModule {}
