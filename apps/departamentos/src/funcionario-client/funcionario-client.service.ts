import {
  FUNCIONARIO_PACKAGE_NAME,
  FUNCIONARIO_SERVICE_NAME,
  FuncionarioServiceClient,
} from '@app/contracts';
import { toRpcException } from '@app/common';
import { Injectable, OnModuleInit, Inject } from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { firstValueFrom } from 'rxjs';

@Injectable()
export class FuncionarioClientService implements OnModuleInit {
  private funcionarioService: FuncionarioServiceClient;

  constructor(
    @Inject(FUNCIONARIO_PACKAGE_NAME) private readonly client: ClientGrpc,
  ) {}

  onModuleInit() {
    this.funcionarioService = this.client.getService<FuncionarioServiceClient>(
      FUNCIONARIO_SERVICE_NAME,
    );
  }

  async getFuncionario(id: string) {
    try {
      return await firstValueFrom(
        this.funcionarioService.getFuncionario({ id }),
      );
    } catch (err) {
      throw toRpcException(err);
    }
  }

  async getFuncionarios(funcionarioIds: string[]) {
    try {
      return await firstValueFrom(
        this.funcionarioService.getFuncionarios({ funcionarioIds }),
      );
    } catch (err) {
      throw toRpcException(err);
    }
  }

  async contarPorDepartamento(departamentoIds: string[]) {
    try {
      return await firstValueFrom(
        this.funcionarioService.contarPorDepartamento({ departamentoIds }),
      );
    } catch (err) {
      throw toRpcException(err);
    }
  }

  async contarPorCargo(cargoIds: string[]) {
    try {
      return await firstValueFrom(
        this.funcionarioService.contarPorCargo({ cargoIds }),
      );
    } catch (err) {
      throw toRpcException(err);
    }
  }
}
