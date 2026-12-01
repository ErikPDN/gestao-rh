import { Module } from '@nestjs/common';
import { AuthenticationService } from './authentication-service.service.js';
import { AuthenticationController } from './authentication-service.controller.js';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { AUTH_PACKAGE_NAME } from '@app/contracts';
import { join } from 'path';
import { grpcCredentials } from '@app/common/grpc/grpc-credentials.js';
import { GRPC_LOADER_OPTIONS } from '@app/common/grpc/grpc-loader.js';
import { grpcChannelOptions } from '@app/common/grpc/grpc-service-config.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['./apps/api-gateway/.env', '.env'],
    }),
    ClientsModule.registerAsync([
      {
        name: AUTH_PACKAGE_NAME,
        useFactory: (configService: ConfigService) => ({
          transport: Transport.GRPC,
          options: {
            package: AUTH_PACKAGE_NAME,
            protoPath: join(process.cwd(), 'proto/auth.proto'),
            url: configService.getOrThrow<string>('AUTH_GRPC_URL'),
            credentials: grpcCredentials(),
            loader: GRPC_LOADER_OPTIONS,
            channelOptions: grpcChannelOptions('auth.AuthService', 25),
          },
        }),
        inject: [ConfigService],
      },
    ]),
  ],
  providers: [AuthenticationService],
  controllers: [AuthenticationController],
  exports: [AuthenticationService],
})
export class AuthenticationModule {}
