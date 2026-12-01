import {
  DEPARTAMENTO_PACKAGE_NAME,
  DEPARTAMENTO_SERVICE_NAME,
  DepartamentoServiceClient,
} from '@app/contracts';
import { toRpcException } from '@app/common';
import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { firstValueFrom } from 'rxjs';

@Injectable()
export class DepartamentoClientService implements OnModuleInit {
  private departamentoService: DepartamentoServiceClient;

  constructor(
    @Inject(DEPARTAMENTO_PACKAGE_NAME) private readonly client: ClientGrpc,
  ) {}

  onModuleInit() {
    this.departamentoService =
      this.client.getService<DepartamentoServiceClient>(
        DEPARTAMENTO_SERVICE_NAME,
      );
  }

  async getDepartamento(id: string) {
    try {
      return await firstValueFrom(
        this.departamentoService.getDepartamento({ id }),
      );
    } catch (err) {
      throw toRpcException(err);
    }
  }

  async getDepartamentos(ids: string[]) {
    try {
      const departamentosResult = await firstValueFrom(
        this.departamentoService.getDepartamentos({ departamentoIds: ids }),
      );
      return departamentosResult.departamentos;
    } catch (err) {
      throw toRpcException(err);
    }
  }

  async removerGestor(funcionarioId: string) {
    try {
      return await firstValueFrom(
        this.departamentoService.removerGestor({ funcionarioId }),
      );
    } catch (err) {
      throw toRpcException(err);
    }
  }

  async getCargo(cargoId: string, departamentoId: string) {
    try {
      return await firstValueFrom(
        this.departamentoService.getCargo({
          cargoId,
          departamentoId,
        }),
      );
    } catch (err) {
      throw toRpcException(err);
    }
  }

  async getCargos(ids: string[]) {
    try {
      const cargosResult = await firstValueFrom(
        this.departamentoService.getCargos({ ids }),
      );
      return cargosResult.cargos;
    } catch (err) {
      throw toRpcException(err);
    }
  }
}
