import { Injectable, Logger } from '@nestjs/common';
import { FuncionarioService } from '../funcionarios-service/funcionario-service.service.js';
import { DepartamentoService } from '../departamentos-service/departamento.service.js';
import { DashboardResult } from '@app/contracts/dashboard/interfaces/dashboard-result.interface.js';

@Injectable()
export class DashboardService {
  private readonly logger = new Logger(DashboardService.name);

  constructor(
    private readonly funcionarioService: FuncionarioService,
    private readonly departamentoService: DepartamentoService,
  ) {}

  async getDashboard(): Promise<DashboardResult> {
    const [f, d] = await Promise.allSettled([
      this.funcionarioService.getDashboard(),
      this.departamentoService.getDashboard(),
    ]);

    // sem nenhum dos dois serviços, não é possível montar o dashboard
    if (f.status === 'rejected' && d.status === 'rejected') throw f.reason;

    if (f.status === 'rejected') {
      this.logger.warn(
        'funcionarios indisponível: dashboard sem dados de funcionários',
      );
    }

    if (d.status === 'rejected') {
      this.logger.warn(
        'departamentos indisponível: dashboard sem dados de departamentos',
      );
    }

    const func = f.status === 'fulfilled' ? f.value : undefined;
    const dep = d.status === 'fulfilled' ? d.value : undefined;

    return {
      funcionariosAtivos: func?.ativos,
      funcionariosDesligados: func?.desligados,
      departamentosAtivos: dep?.ativos,
      departamentosCadastrados: dep?.totalCadastrados,
      cargosAtivos: dep?.cargosAtivos,
      folhaSalarialMensal: func?.folhaSalarialMensal,
      funcionariosPorDepartamento: func?.funcionariosPorDepartamento,
      admissoesRecentes: func?.admissoesRecentes,
    };
  }
}
