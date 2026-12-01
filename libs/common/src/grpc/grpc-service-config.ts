import type { ChannelOptions } from '@grpc/grpc-js';

// só entram métodos que podem ser repetidos sem efeito extra
const METODOS_REPETIVEIS = {
  'funcionario.FuncionarioService': [
    'GetFuncionario',
    'GetFuncionarios',
    'ContarPorDepartamento',
    'ContarPorCargo',
    'GetDashboard',
  ],
  'departamento.DepartamentoService': [
    'GetDepartamento',
    'GetDepartamentos',
    'GetCargo',
    'GetCargos',
    'GetDashboard',
    'RemoverGestor',
  ],
  'auth.AuthService': ['GetUsuario', 'GetAvatares'],
};

export const grpcChannelOptions = (
  service: keyof typeof METODOS_REPETIVEIS,
  timeoutSegundos: number,
): ChannelOptions => {
  // o timeout vale para a chamada inteira, somando as tentativas
  const timeout = `${timeoutSegundos}s`;

  return {
    'grpc.service_config': JSON.stringify({
      methodConfig: [
        {
          name: METODOS_REPETIVEIS[service].map((method) => ({
            service,
            method,
          })),
          timeout,
          retryPolicy: {
            maxAttempts: 3,
            initialBackoff: '0.2s',
            maxBackoff: '2s',
            backoffMultiplier: 2,
            retryableStatusCodes: ['UNAVAILABLE'],
          },
        },
        { name: [{ service }], timeout },
      ],
    }),
  };
};
