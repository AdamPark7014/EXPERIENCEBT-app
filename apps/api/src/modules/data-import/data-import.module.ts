import { Module } from '@nestjs/common';
import { AuditService } from '../../common/audit.service';
import { AiStudioModule } from '../ai-studio/ai-studio.module';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { DataImportController } from './data-import.controller';
import { DataImportService } from './data-import.service';

/** Importar datos de eventos con la IA de la plataforma (Excel, CSV, JSON o respaldo SQL). */
@Module({
  imports: [AuthModule, PrismaModule, AiStudioModule],
  controllers: [DataImportController],
  providers: [DataImportService, AuditService],
})
export class DataImportModule {}
