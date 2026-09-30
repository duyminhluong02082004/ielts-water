import { Module } from "@nestjs/common";
import { validateStorageEnv } from "./storage.env";
import { S3CompatibleStorageService } from "./s3-compatible-storage.service";
import { STORAGE_SERVICE, UnconfiguredStorageService, type StorageService } from "./storage.service";

@Module({
  providers: [
    {
      provide: STORAGE_SERVICE,
      useFactory: (): StorageService => {
        const availability = validateStorageEnv(process.env);
        return availability.configured
          ? new S3CompatibleStorageService(availability.config)
          : new UnconfiguredStorageService();
      },
    },
  ],
  exports: [STORAGE_SERVICE],
})
export class StorageModule {}
