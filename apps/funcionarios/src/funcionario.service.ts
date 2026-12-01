import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { isIndisponivel } from '@app/common';
import { Funcionario } from './entities/funcionario.entity.js';
import { ILike, In, IsNull, Not, Repository } from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';
import {
  CreateFuncionarioDto,
  FuncionarioResult,
  UpdateFuncionarioDto,
  GetFuncionariosQueryDto,
  FuncionarioDashboardResult,
  StatusFuncionario,
  FuncionarioPorDepartamentoResult,
  FuncionarioPaginatedResult,
  IDADE_MINIMA_ADMISSAO,
  FuncionarioPorCargoResult,
} from '@app/contracts';
import { DepartamentoClientService } from './departamento-client/departamento-client.service.js';

@Injectable()
export class FuncionarioService {
  private readonly logger = new Logger(FuncionarioService.name);

  constructor(
    @InjectRepository(Funcionario)
    private funcionarioRepository: Repository<Funcionario>,
    private readonly departamentoClient: DepartamentoClientService,
  ) {}

  async getFuncionarios(
    dto: GetFuncionariosQueryDto,
  ): Promise<FuncionarioPaginatedResult> {
    const {
      funcionarioIds,
      page = 1,
      limit = 20,
      query,
      status,
      departamentoId,
    } = dto;
    const isIdLookup = !!funcionarioIds?.length;

    const statusWhere =
      status === StatusFuncionario.ATIVO
        ? { dataDemissao: IsNull() }
        : status === StatusFuncionario.DESLIGADO
          ? { dataDemissao: Not(IsNull()) }
          : {};

    const baseWhere = {
      ...statusWhere,
      ...(departamentoId ? { departamentoId } : {}),
    };

    const where = isIdLookup
      ? { id: In(funcionarioIds), ...baseWhere }
      : query
        ? [
            { nome: ILike(`%${query}%`), ...baseWhere },
            { cpfCnpj: ILike(`%${query}%`), ...baseWhere },
          ]
        : baseWhere;

    const [funcionarios, total] = await this.funcionarioRepository.findAndCount(
      {
        where,
        order: { nome: 'ASC', id: 'ASC' },
        ...(isIdLookup ? {} : { skip: (page - 1) * limit, take: limit }),
      },
    );

    const departamentosIds = [
      ...new Set(funcionarios.map((f) => f.departamentoId)),
    ];
    const cargosIds = [...new Set(funcionarios.map((f) => f.cargoId))];

    const nomes = await this.buscarNomes(departamentosIds, cargosIds);

    const totalPages = Math.ceil(total / limit);

    return {
      data: funcionarios.map((f) =>
        this.toFuncionarioResponse(
          f,
          nomes.departamentos.get(f.departamentoId) ?? '',
          nomes.cargos.get(f.cargoId) ?? '',
        ),
      ),
      total,
      page: isIdLookup ? 1 : page,
      limit: isIdLookup ? total : limit,
      totalPages,
    };
  }

  async getFuncionario(id: string): Promise<FuncionarioResult> {
    if (!id) {
      throw new BadRequestException('Id do funcionário é obrigatório');
    }

    const funcionario = await this.funcionarioRepository.findOne({
      where: { id },
    });

    if (!funcionario) {
      throw new NotFoundException(`Funcionário com id ${id} não encontrado`);
    }

    const nomes = await this.buscarNomes(
      [funcionario.departamentoId],
      [funcionario.cargoId],
    );

    return this.toFuncionarioResponse(
      funcionario,
      nomes.departamentos.get(funcionario.departamentoId) ?? '',
      nomes.cargos.get(funcionario.cargoId) ?? '',
    );
  }

  async getDashboard(): Promise<FuncionarioDashboardResult> {
    const ativosQuery = this.funcionarioRepository
      .createQueryBuilder('funcionario')
      .where('funcionario.dataDemissao IS NULL');

    const [ativos, total] = await Promise.all([
      ativosQuery.getCount(),
      this.funcionarioRepository.count(),
    ]);

    const somaSalarios = await ativosQuery
      .clone()
      .select('COALESCE(SUM(funcionario.salario), 0)', 'folhaSalarialMensal')
      .getRawOne<{ folhaSalarialMensal: number }>();

    const porDepartamentoRaw = await ativosQuery
      .clone()
      .select('funcionario.departamentoId', 'departamentoId')
      .addSelect('COUNT(*)', 'quantidadeFuncionarios')
      .groupBy('funcionario.departamentoId')
      .limit(7)
      .getRawMany<{ departamentoId: string; quantidadeFuncionarios: number }>();

    const adimitidosRecentemente = await this.funcionarioRepository.find({
      order: { dataAdmissao: 'DESC' },
      take: 5,
    });

    const departamentosIds = [
      ...new Set([
        ...porDepartamentoRaw.map((d) => d.departamentoId),
        ...adimitidosRecentemente.map((f) => f.departamentoId),
      ]),
    ];

    const cargosIds = [
      ...new Set(adimitidosRecentemente.map((f) => f.cargoId)),
    ];

    const nomes = await this.buscarNomes(departamentosIds, cargosIds);

    return {
      ativos,
      desligados: total - ativos,
      folhaSalarialMensal: Number(somaSalarios?.folhaSalarialMensal ?? 0),
      funcionariosPorDepartamento: porDepartamentoRaw.map((row) => ({
        departamentoId: row.departamentoId,
        departamentoNome: nomes.departamentos.get(row.departamentoId) ?? '',
        quantidadeFuncionarios: Number(row.quantidadeFuncionarios),
      })),
      admissoesRecentes: adimitidosRecentemente.map((f) => ({
        funcionarioId: f.id,
        funcionarioNome: f.nome,
        departamentoNome: nomes.departamentos.get(f.departamentoId) ?? '',
        cargoNome: nomes.cargos.get(f.cargoId) ?? '',
        dataAdmissao: f.dataAdmissao,
      })),
    };
  }

  async createFuncionario(
    dto: CreateFuncionarioDto,
  ): Promise<FuncionarioResult> {
    const funcionarioExistente = await this.funcionarioRepository.findOne({
      where: { cpfCnpj: dto.cpfCnpj },
    });

    if (funcionarioExistente) {
      throw new ConflictException('Funcionário com este CPF/CNPJ já existe');
    }

    const [departamento, cargo] = await Promise.all([
      this.departamentoClient.getDepartamento(dto.departamentoId),
      this.departamentoClient.getCargo(dto.cargoId, dto.departamentoId),
    ]);

    if (!departamento) {
      throw new NotFoundException(
        `Departamento com id ${dto.departamentoId} não encontrado`,
      );
    }

    if (!cargo) {
      throw new NotFoundException(
        `Cargo com id ${dto.cargoId} não encontrado no departamento ${dto.departamentoId}`,
      );
    }

    if (dto.salario < cargo.salarioBase || dto.salario > cargo.salarioTeto) {
      throw new BadRequestException(
        `O salário do funcionário deve estar entre ${cargo.salarioBase} e ${cargo.salarioTeto}`,
      );
    }

    this.validarDatas(dto.dataNascimento, dto.dataAdmissao ?? new Date());

    const funcionario = this.funcionarioRepository.create({
      id: crypto.randomUUID(),
      cpfCnpj: dto.cpfCnpj,
      nome: dto.nome,
      departamentoId: dto.departamentoId,
      cargoId: dto.cargoId,
      salario: dto.salario,
      dataNascimento: dto.dataNascimento,
      dataAdmissao: dto.dataAdmissao ? dto.dataAdmissao : new Date(),
    });

    const funcionarioSalvo = await this.funcionarioRepository.save(funcionario);

    return this.toFuncionarioResponse(
      funcionarioSalvo,
      departamento.nome,
      cargo.nome,
    );
  }

  async updateFuncionario(
    id: string,
    dto: UpdateFuncionarioDto,
  ): Promise<FuncionarioResult> {
    const funcionario = await this.funcionarioRepository.findOne({
      where: { id },
    });

    if (!funcionario) {
      throw new NotFoundException(`Funcionário com id ${id} não encontrado`);
    }

    const departamentoId = dto.departamentoId ?? funcionario.departamentoId;
    const cargoId = dto.cargoId ?? funcionario.cargoId;
    const salario = dto.salario ?? Number(funcionario.salario);

    if (dto.dataNascimento !== undefined) {
      this.validarDatas(dto.dataNascimento, new Date(funcionario.dataAdmissao));
    }

    const [departamento, cargo] = await Promise.all([
      this.departamentoClient.getDepartamento(departamentoId),
      this.departamentoClient.getCargo(cargoId, departamentoId),
    ]);

    const vinculoAlterado =
      dto.departamentoId !== undefined ||
      dto.cargoId !== undefined ||
      dto.salario !== undefined;

    if (
      vinculoAlterado &&
      (salario < cargo.salarioBase || salario > cargo.salarioTeto)
    ) {
      throw new BadRequestException(
        `O salário do funcionário deve estar entre ${cargo.salarioBase} e ${cargo.salarioTeto}`,
      );
    }

    funcionario.nome = dto.nome ?? funcionario.nome;
    funcionario.dataNascimento =
      dto.dataNascimento ?? funcionario.dataNascimento;
    funcionario.departamentoId = departamentoId;
    funcionario.cargoId = cargoId;
    funcionario.salario = salario;

    const funcionarioSalvo = await this.funcionarioRepository.save(funcionario);

    return this.toFuncionarioResponse(
      funcionarioSalvo,
      departamento.nome,
      cargo.nome,
    );
  }

  async demitirFuncionario(id: string): Promise<FuncionarioResult> {
    const funcionario = await this.funcionarioRepository.findOne({
      where: { id },
    });

    if (!funcionario) {
      throw new NotFoundException(`Funcionário com id ${id} não encontrado`);
    }

    this.funcionarioRepository.merge(funcionario, { dataDemissao: new Date() });
    const funcionarioSalvo = await this.funcionarioRepository.save(funcionario);

    await this.departamentoClient.removerGestor(funcionarioSalvo.id);

    const [departamento, cargo] = await Promise.all([
      this.departamentoClient.getDepartamento(funcionarioSalvo.departamentoId),
      this.departamentoClient.getCargo(
        funcionarioSalvo.cargoId,
        funcionarioSalvo.departamentoId,
      ),
    ]);

    return this.toFuncionarioResponse(
      funcionarioSalvo,
      departamento?.nome ?? '',
      cargo?.nome ?? '',
    );
  }

  async contarPorDepartamento(
    departamentoIds: string[],
  ): Promise<FuncionarioPorDepartamentoResult[]> {
    if (departamentoIds.length === 0) return [];

    const rows = await this.funcionarioRepository
      .createQueryBuilder('funcionario')
      .select('funcionario.departamentoId', 'departamentoId')
      .addSelect('COUNT(*)', 'quantidadeFuncionarios')
      .where('funcionario.departamentoId IN (:...departamentoIds)', {
        departamentoIds,
      })
      .andWhere('funcionario.dataDemissao IS NULL')
      .groupBy('funcionario.departamentoId')
      .getRawMany<FuncionarioPorDepartamentoResult>();

    return rows.map((row) => ({
      departamentoId: row.departamentoId,
      quantidadeFuncionarios: Number(row.quantidadeFuncionarios),
    }));
  }

  async contarPorCargo(
    cargoIds: string[],
  ): Promise<FuncionarioPorCargoResult[]> {
    if (cargoIds.length === 0) return [];

    const rows = await this.funcionarioRepository
      .createQueryBuilder('funcionario')
      .select('funcionario.cargoId', 'cargoId')
      .addSelect('COUNT(*)', 'quantidadeFuncionarios')
      .where('funcionario.cargoId IN (:...cargoIds)', {
        cargoIds,
      })
      .andWhere('funcionario.dataDemissao IS NULL')
      .groupBy('funcionario.cargoId')
      .getRawMany<FuncionarioPorCargoResult>();

    return rows.map((row) => ({
      cargoId: row.cargoId,
      quantidadeFuncionarios: Number(row.quantidadeFuncionarios),
    }));
  }

  // nas leituras, os funcionários são retornados mesmo sem os nomes
  private async buscarNomes(departamentoIds: string[], cargoIds: string[]) {
    try {
      const [departamentos, cargos] = await Promise.all([
        this.departamentoClient.getDepartamentos(departamentoIds),
        this.departamentoClient.getCargos(cargoIds),
      ]);

      return {
        departamentos: new Map(departamentos.map((d) => [d.id, d.nome])),
        cargos: new Map(cargos.map((c) => [c.id, c.nome])),
      };
    } catch (err) {
      if (!isIndisponivel(err)) throw err;

      this.logger.warn('departamentos indisponível: respondendo sem os nomes');
      return {
        departamentos: new Map<string, string>(),
        cargos: new Map<string, string>(),
      };
    }
  }

  private validarDatas(dataNascimento: Date, dataAdmissao: Date): void {
    const agora = new Date();

    if (dataNascimento > agora) {
      throw new BadRequestException(
        'A data de nascimento não pode ser uma data futura',
      );
    }

    if (dataAdmissao > agora) {
      throw new BadRequestException(
        'A data de admissão não pode ser uma data futura',
      );
    }

    const dataIdadeMinima = new Date(dataNascimento);
    dataIdadeMinima.setFullYear(
      dataIdadeMinima.getFullYear() + IDADE_MINIMA_ADMISSAO,
    );

    if (dataAdmissao < dataIdadeMinima) {
      throw new BadRequestException(
        `O funcionário deve ter pelo menos ${IDADE_MINIMA_ADMISSAO} anos na data de admissão`,
      );
    }
  }

  private toFuncionarioResponse(
    funcionario: Funcionario,
    departamentoNome: string,
    cargoNome: string,
  ): FuncionarioResult {
    return {
      id: funcionario.id,
      cpfCnpj: funcionario.cpfCnpj,
      nome: funcionario.nome,
      departamento: departamentoNome,
      departamentoId: funcionario.departamentoId,
      cargo: cargoNome,
      cargoId: funcionario.cargoId,
      salario: funcionario.salario,
      dataNascimento: funcionario.dataNascimento,
      dataAdmissao: funcionario.dataAdmissao,
      dataDemissao: funcionario.dataDemissao,
    };
  }
}
