import { RpcException } from '@nestjs/microservices';
import { ServiceError, status } from '@grpc/grpc-js';

export const toRpcException = (err: unknown): RpcException => {
  const { code, details } = err as Partial<ServiceError>;

  return new RpcException({
    code: code ?? status.INTERNAL,
    message: details ?? 'Erro interno do servidor.',
  });
};
