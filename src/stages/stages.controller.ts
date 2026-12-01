import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
// import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CreateStageDto } from './dto/create-stage.dto.js';
import { UpdateStageDto } from './dto/update-stage.dto.js';
import { StagesService } from './stages.service.js';
import { AuthGuard } from '@nestjs/passport';

// JwtAuthGuard

@Controller('stages')
@UseGuards(AuthGuard('jwt'))
export class StagesController {
  constructor(private readonly stagesService: StagesService) {}

  private getTenantId(req: any): number {
    return req.user.tenantId ?? req.user.tenant_id;
  }

  @Get()
  findAll(@Request() req: any) {
    return this.stagesService.findAllByTenant(this.getTenantId(req));
  }

  @Post()
  create(@Request() req: any, @Body() dto: CreateStageDto) {
    return this.stagesService.create(this.getTenantId(req), dto);
  }

  @Patch(':id')
  update(
    @Request() req: any,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateStageDto,
  ) {
    return this.stagesService.update(this.getTenantId(req), id, dto);
  }

  @Delete(':id')
  remove(@Request() req: any, @Param('id', ParseIntPipe) id: number) {
    return this.stagesService.remove(this.getTenantId(req), id);
  }
}