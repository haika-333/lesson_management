// 学年の選択肢。並べかえもこの順で行う
export const GRADES = [
  "未就園",
  "年少",
  "年中",
  "年長",
  "小1",
  "小2",
  "小3",
  "小4",
  "小5",
  "小6",
  "中1",
  "中2",
  "中3",
  "高1",
  "高2",
  "高3",
  "大学生",
  "大学院",
  "専門学校",
  "大人",
];

interface GradeFields {
  grade?: string;
  age?: number | string;
}

// 学年を選んだ生徒を先に、まだ選んでいない生徒を年齢順で後ろに並べる
export const compareGrade = (a: GradeFields, b: GradeFields): number => {
  const rank = ({ grade }: GradeFields) => {
    const index = GRADES.indexOf(grade ?? "");
    return index === -1 ? GRADES.length : index;
  };
  return rank(a) - rank(b) || Number(a.age ?? 0) - Number(b.age ?? 0);
};

// 学年をまだ選んでいない生徒は、前に登録した年齢を出す
export const formatGrade = ({ grade, age }: GradeFields): string => {
  if (grade) return grade;
  return age ? `${age}歳` : "—";
};
