import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error('DATABASE_URL não configurada');

const prisma = new PrismaClient({
  adapter: new PrismaPg({
    connectionString,
    max: 5,
    connectionTimeoutMillis: 5_000,
  }),
});

const stageConfiguration = [
  {
    code: 'SMT',
    name: 'Inserção SMT',
    shortName: 'SMT',
    sequenceOrder: 1,
    qualityGate: false,
    idealCycleTimeSeconds: 1.1,
    stationCode: 'FUJI-01',
    stationName: 'Insersora SMT',
    equipmentType: 'FUJI NXT III',
  },
  {
    code: 'SPI',
    name: 'Inspeção de Pasta de Solda',
    shortName: 'SPI',
    sequenceOrder: 2,
    qualityGate: true,
    idealCycleTimeSeconds: 0.7,
    stationCode: 'SPI-01',
    stationName: 'Inspeção SPI',
    equipmentType: 'Koh Young KY8030',
  },
  {
    code: 'REFLOW',
    name: 'Forno de Refusão',
    shortName: 'REFLOW',
    sequenceOrder: 3,
    qualityGate: false,
    idealCycleTimeSeconds: 0.9,
    stationCode: 'REFLOW-01',
    stationName: 'Forno de Refusão',
    equipmentType: 'Heller 1809 MK7',
  },
  {
    code: 'AOI',
    name: 'Inspeção Óptica Automatizada',
    shortName: 'AOI',
    sequenceOrder: 4,
    qualityGate: true,
    idealCycleTimeSeconds: 0.6,
    stationCode: 'AOI-01',
    stationName: 'Inspeção AOI',
    equipmentType: 'Omron VT-S730',
  },
  {
    code: 'ICT',
    name: 'Teste In-Circuit',
    shortName: 'ICT',
    sequenceOrder: 5,
    qualityGate: true,
    idealCycleTimeSeconds: 1.8,
    stationCode: 'ICT-01',
    stationName: 'Teste ICT',
    equipmentType: 'Keysight i3070',
  },
  {
    code: 'FCT',
    name: 'Teste Funcional',
    shortName: 'FCT',
    sequenceOrder: 6,
    qualityGate: true,
    idealCycleTimeSeconds: 2.4,
    stationCode: 'FCT-01',
    stationName: 'Teste FCT',
    equipmentType: 'Bancada funcional',
  },
];

async function main() {
  for (const configuration of stageConfiguration) {
    const stage = await prisma.processStage.upsert({
      where: { code: configuration.code },
      update: {
        name: configuration.name,
        shortName: configuration.shortName,
        sequenceOrder: configuration.sequenceOrder,
        qualityGate: configuration.qualityGate,
        idealCycleTimeSeconds: configuration.idealCycleTimeSeconds,
      },
      create: {
        code: configuration.code,
        name: configuration.name,
        shortName: configuration.shortName,
        sequenceOrder: configuration.sequenceOrder,
        qualityGate: configuration.qualityGate,
        idealCycleTimeSeconds: configuration.idealCycleTimeSeconds,
      },
    });

    await prisma.station.upsert({
      where: { stationCode: configuration.stationCode },
      update: {
        processStageId: stage.id,
        name: configuration.stationName,
        equipmentType: configuration.equipmentType,
        active: true,
      },
      create: {
        processStageId: stage.id,
        stationCode: configuration.stationCode,
        name: configuration.stationName,
        equipmentType: configuration.equipmentType,
      },
    });
  }
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error: unknown) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
