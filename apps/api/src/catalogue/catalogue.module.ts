import { S3ObjectStorage } from '@autosale/integrations';
import { ProductPhotos } from './product-photos.js';
import type { ApiEnv } from '@autosale/config/api-env';
import { createPrismaClient } from '@autosale/database';
import { DynamicModule, Module } from '@nestjs/common';

import { CatalogueController } from './catalogue.controller.js';
import { CatalogueService } from './catalogue.service.js';

@Module({})
export class CatalogueModule {
  static register(env: ApiEnv): DynamicModule {
    return {
      module: CatalogueModule,
      controllers: [CatalogueController],
      providers: [{ provide: CatalogueService, useFactory: () => new CatalogueService(
        createPrismaClient(env.DATABASE_URL),
        new ProductPhotos(new S3ObjectStorage({
          endpoint: env.S3_ENDPOINT, region: env.S3_REGION, bucket: env.S3_BUCKET,
          accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY, forcePathStyle: true,
        }), env.APP_PUBLIC_URL),
      ) }],
    };
  }
}
