import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

async function main() {
  const jsonPath = path.join(__dirname, 'words_dataset.json');
  if (!fs.existsSync(jsonPath)) {
    console.error('File words_dataset.json không tồn tại!');
    process.exit(1);
  }

  console.log('Đang đọc dataset từ:', jsonPath);
  const rawData = fs.readFileSync(jsonPath, 'utf-8');
  const words: Array<{ word: string; frequency: number; rank: number }> = JSON.parse(rawData);

  console.log(`Tìm thấy ${words.length} từ vựng trong dataset.`);

  // Ensure pg_trgm extension is enabled
  try {
    await prisma.$executeRawUnsafe('CREATE EXTENSION IF NOT EXISTS pg_trgm;');
    console.log('✓ Extension pg_trgm đã được kích hoạt trên PostgreSQL.');
  } catch (err: any) {
    console.warn('Lưu ý khi kích hoạt pg_trgm:', err.message);
  }

  // Create GIN trigram index on word column if missing to optimize fuzzy search
  try {
    await prisma.$executeRawUnsafe(`
      CREATE INDEX IF NOT EXISTS idx_dictionary_words_trgm 
      ON dictionary_words USING gin (word gin_trgm_ops);
    `);
    console.log('✓ Index GIN trigram cho dictionary_words(word) đã được tạo.');
  } catch (err: any) {
    console.warn('Lưu ý khi tạo index trigram:', err.message);
  }

  const batchSize = 3000;
  let inserted = 0;

  for (let i = 0; i < words.length; i += batchSize) {
    const chunk = words.slice(i, i + batchSize);
    await prisma.dictionaryWord.createMany({
      data: chunk,
      skipDuplicates: true,
    });
    inserted += chunk.length;
    console.log(`Đã nạp ${inserted} / ${words.length} từ...`);
  }

  const count = await prisma.dictionaryWord.count();
  console.log(`✅ Hoàn tất nạp dữ liệu! Tổng số từ trong bảng dictionary_words: ${count}`);
}

main()
  .catch((e) => {
    console.error('Lỗi khi nạp dataset từ điển:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
