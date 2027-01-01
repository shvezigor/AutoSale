import type { ApiEnv } from '@autosale/config/api-env';
import { DynamicModule, Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';

import type { StartupQueues } from './queue/startup-queues.js';
import { HealthController } from './health/health.controller.js';
import { ConversationsModule } from './conversations/conversations.module.js';
import { MetaModule } from './meta/meta.module.js';
import { MediaModule } from './media/media.module.js';
import { OrderSettingsModule } from './settings/order-settings.module.js';
import { OrdersModule } from './orders/orders.module.js';
import { AuthModule } from './auth/auth.module.js';
import { TeamModule } from './team/team.module.js';
import { AdminModule } from './admin/admin.module.js';
import { InstagramOAuthModule } from './integrations/instagram-oauth.module.js';
import { FacebookOAuthModule } from './integrations/facebook-oauth.module.js';
import { TikTokOAuthModule } from './integrations/tiktok-oauth.module.js';
import { DemoScenarioModule } from './demo/demo-scenario.module.js';
import { CatalogueModule } from './catalogue/catalogue.module.js';
import { CatalogueImportModule } from './catalogue-import/catalogue-import.module.js';
import { CatalogueSourcesModule } from './catalogue-sources/catalogue-sources.module.js';
import { GoogleOAuthModule } from './integrations/google-oauth.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { TelegramModule } from './integrations/telegram.module.js';
import { DeliveryModule } from './delivery/delivery.module.js';
import { DashboardModule } from './dashboard/dashboard.module.js';
import { DemoLeadsModule } from './demo-leads/demo-leads.module.js';
import { CommercialSettingsModule } from './commercial-settings/commercial-settings.module.js';
import { TenantLifecycleExceptionFilter } from './common/tenant-lifecycle-exception.filter.js';
import { SearchModule } from './search/search.module.js';
import { TikTokModule } from './tiktok/tiktok.module.js';
import { ConversionModule } from './conversion/conversion.module.js';

@Module({
  controllers: [HealthController],
})
export class AppModule {
  static register(env: ApiEnv, startup: StartupQueues): DynamicModule {
    return {
      module: AppModule,
      imports: [
        AuthModule.register(env),
        TeamModule.register(env),
        AdminModule.register(env, startup),
        ConversationsModule.register(env),
        MediaModule.register(env),
        MetaModule.register(env),
        OrderSettingsModule.register(env),
        OrdersModule.register(env),
        InstagramOAuthModule.register(env),
        FacebookOAuthModule.register(env),
        TikTokOAuthModule.register(env),
        GoogleOAuthModule.register(env),
        NotificationsModule.register(env),
        TelegramModule.register(env, startup),
        DemoScenarioModule.register(env),
        CatalogueModule.register(env),
        CatalogueImportModule.register(env),
        CatalogueSourcesModule.register(env),
        DeliveryModule.register(env, startup),
        DashboardModule.register(env),
        DemoLeadsModule.register(env, startup),
        CommercialSettingsModule.register(env),
        SearchModule.register(env),
        TikTokModule.register(env),
        ConversionModule.register(env),
      ],
      providers: [{ provide: APP_FILTER, useClass: TenantLifecycleExceptionFilter }],
    };
  }
}
