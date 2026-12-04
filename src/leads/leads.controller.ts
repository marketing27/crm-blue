import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
// import { ApiKeyGuard } from '../api-keys/api-keys.guard.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { CreateCompanionDto, UpdateCompanionDto } from './dto/companion.dto.js';
import { CreateLeadDto } from './dto/create-lead.dto.js';
import { UpdateLeadDto } from './dto/update-lead.dto.js';
import { LeadsService } from './leads.service.js';
import { ApiKeyGuard } from '../api-keys/guards/api-key.guard.js';

@Controller('leads')
export class LeadsController {
  constructor(private readonly leadsService: LeadsService) {}

  @Post()
  @UseGuards(ApiKeyGuard)
  create(@Req() request: any, @Body() createLeadDto: CreateLeadDto) {
    return this.leadsService.registerFromWebhook(request.tenantId, createLeadDto);
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  findAll(
    @Req() request: any,
    @Query('stage_id') stageId?: string,
    @Query('user_id') userId?: string,
    @Query('estado') estado?: string,
    @Query('search') search?: string,
  ) {
    return this.leadsService.getLeadsByTenant(
      request.user.tenantId,
      request.user,
      {
        stage_id: stageId ? Number(stageId) : undefined,
        user_id: userId ? Number(userId) : undefined,
        estado,
        search,
      },
    );
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  findOne(@Req() request: any, @Param('id', ParseIntPipe) id: number) {
    return this.leadsService.getLeadById(request.user.tenantId, id);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  update(
    @Req() request: any,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateLeadDto,
  ) {
    return this.leadsService.updateLead(request.user.tenantId, id, dto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  remove(@Req() request: any, @Param('id', ParseIntPipe) id: number) {
    return this.leadsService.deleteLead(request.user.tenantId, id);
  }

  // Endpoints de Acompañantes
  @Post(':id/companions')
  @UseGuards(JwtAuthGuard)
  addCompanion(
    @Req() request: any,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateCompanionDto,
  ) {
    return this.leadsService.addCompanion(request.user.tenantId, id, dto);
  }

  @Patch(':id/companions/:companionId')
  @UseGuards(JwtAuthGuard)
  updateCompanion(
    @Req() request: any,
    @Param('id', ParseIntPipe) id: number,
    @Param('companionId', ParseIntPipe) companionId: number,
    @Body() dto: UpdateCompanionDto,
  ) {
    return this.leadsService.updateCompanion(
      request.user.tenantId,
      id,
      companionId,
      dto,
    );
  }

  @Delete(':id/companions/:companionId')
  @UseGuards(JwtAuthGuard)
  removeCompanion(
    @Req() request: any,
    @Param('id', ParseIntPipe) id: number,
    @Param('companionId', ParseIntPipe) companionId: number,
  ) {
    return this.leadsService.removeCompanion(
      request.user.tenantId,
      id,
      companionId,
    );
  }
}