import { RpcException } from '@nestjs/microservices';
import { ServiceError, status } from '@grpc/grpc-js';

export const toRpcException = (err: unknown): RpcException => {
  const { code, details } = err as Partial<ServiceError>;

  return new RpcException({
    code: code ?? status.INTERNAL,
    message: details ?? 'Erro interno do servidor.',
  });
};

export const isIndisponivel = (err: unknown): boolean => {
  if (!(err instanceof RpcException)) return false;

  const { code } = err.getError() as { code?: status };
  return code === status.UNAVAILABLE || code === status.DEADLINE_EXCEEDED;
};
