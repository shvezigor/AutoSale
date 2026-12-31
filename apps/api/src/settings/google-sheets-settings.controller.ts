import { BadRequestException, Body, Controller, Get, Inject, Patch, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { exportLayoutSchema } from '@autosale/contracts';
import { z } from 'zod';
import type { AuthPrincipal } from '@autosale/contracts/auth';

import { CurrentPrincipal, RequireMembership } from '../auth/auth.decorators.js';
import { GoogleSheetsSettingsService } from './google-sheets-settings.service.js';

const destinationSchema = z.object({ spreadsheetId: z.string().trim().min(5).max(200), sheetName: z.string().min(1).max(100).refine(s => !!s.trim()) }).strict();

const location = destinationSchema.extend({ headerRow: z.number().int().min(1).max(1000) });
const preview = location.extend({ useAI: z.boolean() });
const confirmation = location.extend({ layout: exportLayoutSchema, initialize: z.boolean(), addKey: z.boolean() });

@ApiTags('settings')
@Controller('api/settings/google-sheets')
@RequireMembership('OWNER')
export class GoogleSheetsSettingsController {
  constructor(@Inject(GoogleSheetsSettingsService) private readonly settings: GoogleSheetsSettingsService) {}

  @Get() get(@CurrentPrincipal() principal: AuthPrincipal) { return this.settings.get(principal.tenantId!); }

  @Patch() update(@CurrentPrincipal() principal: AuthPrincipal, @Body() body: unknown) {
    const parsed = destinationSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Invalid Google Sheets destination');
    return this.settings.update(principal.tenantId!, parsed.data);
  }

  @Post('preview') preview(@CurrentPrincipal() principal: AuthPrincipal, @Body() body: unknown) {
    const parsed = preview.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Invalid export selection');
    return this.settings.preview(principal.tenantId!, parsed.data);
  }

  @Post('confirm') confirm(@CurrentPrincipal() principal: AuthPrincipal, @Body() body: unknown) {
    const parsed = confirmation.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Invalid export mapping');
    return this.settings.confirm(principal.tenantId!, parsed.data);
  }

  @Post('convert-excel') convert(@CurrentPrincipal() principal: AuthPrincipal, @Body() body: unknown) {
    const parsed = z.object({ fileId: z.string().regex(/^[a-zA-Z0-9_-]{5,200}$/) }).strict().safeParse(body);
    if (!parsed.success) throw new BadRequestException('Invalid file');
    return this.settings.convertExcel(principal.tenantId!, parsed.data.fileId);
  }

  @Post('validate') validate(@CurrentPrincipal() principal: AuthPrincipal) { return this.settings.validate(principal.tenantId!, principal.userId); }
}
