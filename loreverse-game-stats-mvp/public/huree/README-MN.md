# Хүрээ — LOREVERSE GAME доторх бие даасан интерфэйс

Энэ хавтас нь Хүрээ UI-ийн эх кодыг тусгаарлан хадгалах зориулалттай. Үндсэн LOREVERSE GAME-ийн нүүр болон одоогийн Community UI-г солихгүй.

Эх хувилбар нь React + Vite + WebSocket бөгөөд хэрэглэгч болон мессежийн demo өгөгдлийг өөрийн local JSON store-д хадгалдаг. Production-д нэвтрүүлэхийн өмнө demo identity-г Supabase Auth-той холбож, persistent store-г Supabase schema/RLS-ээр солих шаардлагатай.

Одоогоор энэ замд UI source-ийг байршуулж байгаа бөгөөд одоогийн Express app-д production route залгах өөрчлөлт хийгдээгүй.