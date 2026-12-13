import { PrismaClient } from '@prisma/client';
import * as xlsx from 'xlsx';
import * as path from 'path';
import * as fs from 'fs';
import { randomUUID } from 'crypto';

const prisma = new PrismaClient();

// Regex matching accented Vietnamese characters to detect group headers in Excel sheets
const VIETNAMESE_REGEX = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

// Color palette and descriptions for standard topics
const TOPIC_METADATA: Record<string, { color: string; description: string }> = {
  'Trending chart': {
    color: '#3B82F6',
    description: 'Từ vựng miêu tả biểu đồ xu hướng, biến động tăng giảm và phân tích số liệu IELTS Writing Task 1.',
  },
  'Society': {
    color: '#8B5CF6',
    description: 'Từ vựng về các vấn đề xã hội, văn hóa, cộng đồng và nhân khẩu học.',
  },
  'Work & Study': {
    color: '#059669',
    description: 'Từ vựng chuyên đề công việc, nghề nghiệp, môi trường học thuật và nghiên cứu.',
  },
  'Environment': {
    color: '#10B981',
    description: 'Từ vựng về môi trường, sinh thái, biến đổi khí hậu và bảo tồn thiên nhiên.',
  },
  'Technology': {
    color: '#0284C7',
    description: 'Từ vựng công nghệ thông tin, trí tuệ nhân tạo, thiết bị số và chuyển đổi số.',
  },
  'Traffic': {
    color: '#F59E0B',
    description: 'Từ vựng về giao thông đô thị, phương tiện công cộng và hạ tầng giao thông.',
  },
  'Friendship': {
    color: '#EC4899',
    description: 'Từ vựng về tình bạn, các mối quan hệ xã hội và sự gắn kết con người.',
  },
  'Health': {
    color: '#EF4444',
    description: 'Từ vựng về sức khỏe, dinh dưỡng, y tế và lối sống lành mạnh.',
  },
};

function getExcelFilePath(): string {
  const candidatePaths = [
    path.resolve(process.cwd(), 'Vocabulary.xlsx'),
    path.resolve(process.cwd(), '../Vocabulary.xlsx'),
    path.resolve(__dirname, '../../Vocabulary.xlsx'),
    path.resolve(__dirname, '../../../Vocabulary.xlsx'),
  ];

  for (const p of candidatePaths) {
    if (fs.existsSync(p)) {
      return p;
    }
  }

  throw new Error(`Không tìm thấy file Vocabulary.xlsx tại các đường dẫn: ${candidatePaths.join(', ')}`);
}

interface ParsedWord {
  word: string;
  meaningVi: string;
  partOfSpeech: string | null;
  example: string | null;
  tags: string[];
}

interface ParsedSheet {
  topicName: string;
  words: ParsedWord[];
}

function parseWorkbook(excelPath: string): ParsedSheet[] {
  console.log(`📖 Đang đọc file Excel từ: ${excelPath}`);
  const workbook = xlsx.readFile(excelPath);
  const parsedSheets: ParsedSheet[] = [];

  for (const sheetName of workbook.SheetNames) {
    // Skip empty Template sheet
    if (sheetName.trim().toLowerCase() === 'template') {
      continue;
    }

    const sheet = workbook.Sheets[sheetName];
    const rawRows = xlsx.utils.sheet_to_json<any[]>(sheet, { header: 1 });
    if (!rawRows || rawRows.length === 0) continue;

    const header = (rawRows[0] || []).map((h: any) => String(h || '').trim());
    const vocabIdx = header.findIndex((h: string) => /vocab/i.test(h));
    const meaningIdx = header.findIndex((h: string) => /meaning/i.test(h));
    const typeIdx = header.findIndex((h: string) => /type/i.test(h));
    const contextIdx = header.findIndex((h: string) => /context/i.test(h));
    const synIdx = header.findIndex((h: string) => /synonym/i.test(h));

    let currentSubGroup: string | null = null;
    const wordsInSheet: ParsedWord[] = [];

    for (let r = 1; r < rawRows.length; r++) {
      const row = rawRows[r];
      if (!row || row.length === 0 || row.every((c: any) => c == null || String(c).trim() === '')) {
        continue;
      }

      const nonNullCells = row
        .map((c: any, i: number) => ({ col: i, val: c != null ? String(c).trim() : '' }))
        .filter((item: { col: number; val: string }) => item.val !== '');

      // If a row has only 1 populated cell with accented Vietnamese text -> treat as trend group section header
      if (nonNullCells.length === 1 && VIETNAMESE_REGEX.test(nonNullCells[0].val)) {
        currentSubGroup = nonNullCells[0].val;
        continue;
      }

      // Extract vocabulary word
      const rawWord = vocabIdx >= 0 ? row[vocabIdx] : (row[1] || row[0]);
      if (!rawWord || String(rawWord).trim() === '') {
        continue;
      }

      const word = String(rawWord).trim();

      // Extract Vietnamese meaning
      let meaningVi = meaningIdx >= 0 && row[meaningIdx] ? String(row[meaningIdx]).trim() : null;
      if (!meaningVi && currentSubGroup) {
        meaningVi = currentSubGroup;
      }
      if (!meaningVi) {
        meaningVi = word;
      }

      // Extract part of speech
      const rawType = typeIdx >= 0 && row[typeIdx] ? String(row[typeIdx]).trim().toLowerCase() : null;
      let partOfSpeech: string | null = null;
      if (rawType) {
        if (rawType.includes('noun')) partOfSpeech = 'noun';
        else if (rawType.includes('verb')) partOfSpeech = 'verb';
        else if (rawType.includes('adj')) partOfSpeech = 'adjective';
        else if (rawType.includes('adv')) partOfSpeech = 'adverb';
        else if (rawType.includes('prep')) partOfSpeech = 'preposition';
        else partOfSpeech = rawType;
      }

      // Extract contextual example sentence
      const example = contextIdx >= 0 && row[contextIdx] ? String(row[contextIdx]).trim() : null;

      // Extract synonyms / tags
      const synonym = synIdx >= 0 && row[synIdx] ? String(row[synIdx]).trim() : null;
      const tags: string[] = [];
      if (currentSubGroup) {
        tags.push(currentSubGroup);
      }
      if (synonym) {
        const parts = synonym.split(/[\/,;]/).map((s) => s.trim()).filter(Boolean);
        tags.push(...parts);
      }

      // Split slash-separated entries into distinct vocabulary records
      if (word === 'show a downward trend/trajectory') {
        wordsInSheet.push(
          { word: 'show a downward trend', meaningVi, partOfSpeech, example, tags },
          { word: 'show a downward trajectory', meaningVi, partOfSpeech, example, tags }
        );
      } else if (word === 'level off/out') {
        wordsInSheet.push(
          { word: 'level off', meaningVi, partOfSpeech, example, tags },
          { word: 'level out', meaningVi, partOfSpeech, example, tags }
        );
      } else if (word === 'remain steady/unchangable/stable') {
        wordsInSheet.push(
          { word: 'remain steady', meaningVi, partOfSpeech, example, tags },
          { word: 'remain stable', meaningVi, partOfSpeech, example, tags },
          { word: 'remain unchangeable', meaningVi, partOfSpeech, example, tags }
        );
      } else if (word === 'have a busy study/work schedule') {
        wordsInSheet.push(
          {
            word: 'have a busy study schedule',
            meaningVi: 'có một lịch trình học tập bận rộn',
            partOfSpeech: 'phrase',
            example: 'Even though I have a busy study schedule, I still have time to take part in extracurricular activities in university.',
            tags
          },
          {
            word: 'have a busy work schedule',
            meaningVi: 'có một lịch trình làm việc bận rộn',
            partOfSpeech: 'phrase',
            example: 'Even though I have a busy work schedule, I still have time to take part in extracurricular activities in university.',
            tags
          }
        );
      } else {
        wordsInSheet.push({
          word,
          meaningVi,
          partOfSpeech,
          example,
          tags,
        });
      }
    }

    parsedSheets.push({
      topicName: sheetName.trim(),
      words: wordsInSheet,
    });
  }

  return parsedSheets;
}

async function main() {
  const userId = '00000000-0000-0000-0000-000000000001';

  console.log('🔄 Đang khởi tạo tài khoản Local mặc định...');
  const profile = await prisma.profile.upsert({
    where: { id: userId },
    update: {
      email: 'local@vcab.app',
      displayName: 'VCab Learner',
    },
    create: {
      id: userId,
      email: 'local@vcab.app',
      displayName: 'VCab Learner',
    },
  });

  console.log('🧹 Đang làm sạch toàn bộ dữ liệu cũ trong database...');
  await prisma.wordExample.deleteMany({});
  await prisma.word.deleteMany({});
  await prisma.topic.deleteMany({});
  console.log('✨ Đã xóa sạch dữ liệu cũ thành công!');

  const excelPath = getExcelFilePath();
  const parsedSheets = parseWorkbook(excelPath);

  let totalTopicsCreated = 0;
  let totalWordsCreated = 0;

  for (const sheetData of parsedSheets) {
    const topicMeta = TOPIC_METADATA[sheetData.topicName] || {
      color: '#6366F1',
      description: `Kho từ vựng chủ đề ${sheetData.topicName}.`,
    };

    console.log(`\n📁 Đang tạo Chủ đề: "${sheetData.topicName}" (${sheetData.words.length} từ vựng)...`);
    const topic = await prisma.topic.create({
      data: {
        userId: profile.id,
        name: sheetData.topicName,
        description: topicMeta.description,
        color: topicMeta.color,
      },
    });
    totalTopicsCreated++;

    for (const item of sheetData.words) {
      const mainMeaningId = randomUUID();
      await prisma.word.create({
        data: {
          userId: profile.id,
          mainTopicId: topic.id,
          word: item.word,
          partOfSpeech: item.partOfSpeech,
          meaningVi: item.meaningVi,
          meaningEn: null,
          example: item.example,
          exampleVi: null,
          tags: item.tags,
          meanings: [
            {
              id: mainMeaningId,
              isMain: true,
              partOfSpeech: item.partOfSpeech || 'other',
              meaningVi: item.meaningVi,
              meaningEn: '',
              example: item.example || '',
              exampleVi: '',
            },
          ],
        },
      });
      totalWordsCreated++;
    }
  }

  // Automatically group words sharing the same Vietnamese meaning into synonym clusters
  console.log('\n🔗 Đang tự động gom nhóm từ đồng nghĩa cho các từ có cùng nghĩa tiếng Việt...');
  const allWords = await prisma.word.findMany({ where: { userId: profile.id } });
  const cleanMeaning = (str: string) => (str || '').toLowerCase().trim().replace(/[.,;?!]/g, '').replace(/\s+/g, ' ');

  const meaningGroups = new Map<string, typeof allWords>();
  for (const w of allWords) {
    const k = cleanMeaning(w.meaningVi);
    if (!meaningGroups.has(k)) meaningGroups.set(k, []);
    meaningGroups.get(k)!.push(w);
  }

  for (const [, wordList] of meaningGroups.entries()) {
    if (wordList.length > 1) {
      for (const currentWord of wordList) {
        const synMap = new Map<string, any>();
        if (Array.isArray(currentWord.synonyms)) {
          for (const s of currentWord.synonyms as any[]) {
            if (s && s.word && s.word.trim().toLowerCase() !== currentWord.word.trim().toLowerCase()) {
              synMap.set(s.word.trim().toLowerCase(), s);
            }
          }
        }
        for (const otherWord of wordList) {
          if (otherWord.id === currentWord.id) continue;
          const otherLower = otherWord.word.trim().toLowerCase();
          if (otherLower === currentWord.word.trim().toLowerCase()) continue;

          synMap.set(otherLower, {
            word: otherWord.word,
            meaningVi: otherWord.meaningVi,
            inUserVocabulary: true,
            wordId: otherWord.id,
          });
        }
        await prisma.word.update({
          where: { id: currentWord.id },
          data: { synonyms: Array.from(synMap.values()) },
        });
      }
    }
  }

  // Specific study/work schedule synonym pair
  const studyWord = allWords.find((w) => w.word.toLowerCase() === 'have a busy study schedule');
  const workWord = allWords.find((w) => w.word.toLowerCase() === 'have a busy work schedule');
  if (studyWord && workWord) {
    await prisma.word.update({
      where: { id: studyWord.id },
      data: {
        synonyms: [{ word: workWord.word, meaningVi: workWord.meaningVi, inUserVocabulary: true, wordId: workWord.id }],
      },
    });
    await prisma.word.update({
      where: { id: workWord.id },
      data: {
        synonyms: [{ word: studyWord.word, meaningVi: studyWord.meaningVi, inUserVocabulary: true, wordId: studyWord.id }],
      },
    });
  }

  console.log('\n======================================================');
  console.log(`🎉 HOÀN TẤT SEED DỮ LIỆU TỪ EXCEL VÀO DATABASE!`);
  console.log(`📌 Tổng số chủ đề (Topics) đã tạo: ${totalTopicsCreated}`);
  console.log(`📚 Tổng số từ vựng (Words) đã tạo: ${totalWordsCreated}`);
  console.log('======================================================\n');
}

main()
  .catch((e) => {
    console.error('❌ Lỗi khi seed dữ liệu từ Excel:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
