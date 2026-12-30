import { InstagramPhotoReplies } from './instagram-photo-replies.js';
import { S3ObjectStorage } from '@autosale/integrations';
import type { ApiEnv } from '@autosale/config/api-env';
import { createPrismaClient, PlatformChannelGate } from '@autosale/database';
import { DynamicModule, Module } from '@nestjs/common';

import { ConversationsController } from './conversations.controller.js';
import { ReplyDraftsController } from './reply-drafts.controller.js';
import { ReplyDraftsService, type ReplyDraftQueue } from './reply-drafts.service.js';
import { ConversationsService, type InstagramMessageQueue } from './conversations.service.js';
import { AI_REPLY_QUEUE, INSTAGRAM_QUEUE, QueueModule } from '../queue/queue.module.js';
import { platformChannelDeployment } from '../integrations/platform-channel-deployment.js';

@Module({})
export class ConversationsModule {
  static register(env: ApiEnv): DynamicModule {
    return {
      module: ConversationsModule,
      imports: [QueueModule.register(env.REDIS_URL)],
      controllers: [ConversationsController, ReplyDraftsController],
      providers: [
        {
          provide: ReplyDraftsService,
          inject: [AI_REPLY_QUEUE],
          useFactory: (queue: ReplyDraftQueue) => new ReplyDraftsService(createPrismaClient(env.DATABASE_URL), queue),
        },
        {
          provide: ConversationsService,
          inject: [INSTAGRAM_QUEUE],
          useFactory: (queue: InstagramMessageQueue) => {
            const prisma = createPrismaClient(env.DATABASE_URL);
            return new ConversationsService(
              prisma,
              queue,
              new PlatformChannelGate(prisma, platformChannelDeployment(env)),
              new InstagramPhotoReplies(prisma, new S3ObjectStorage({
                endpoint: env.S3_ENDPOINT, region: env.S3_REGION, bucket: env.S3_BUCKET,
                accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY, forcePathStyle: true,
              }), env.APP_PUBLIC_URL),
            );
          },
        },
      ],
    };
  }
}
