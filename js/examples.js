/**
 * Built-in Preset Examples
 * Provides classic computer science algorithms for students and developers.
 */

import { FlowchartModel } from './model.js';

export const examples = [
  {
    id: 'voting_age',
    titleTh: '1. ตรวจสอบสิทธิเลือกตั้ง (เงื่อนไข 2 ทางเลือก)',
    titleEn: '1. Voting Eligibility (age >= 18)',
    descTh: 'ประกาศตัวแปรอายุ รับค่าจากผู้ใช้ และตรวจสอบเงื่อนไขอายุตั้งแต่ 18 ปีขึ้นไปเพื่อแสดงสิทธิเลือกตั้ง',
    descEn: 'Declare Integer age, Input age, and test If (age >= 18) for voting eligibility',
    category: 'condition',
    program: {
      id: 'root',
      name: 'Main',
      nodes: [
        { id: 'start_1', type: 'start', data: { name: 'Main' } },
        { id: 'dec_age', type: 'declare', data: { name: 'age', varType: 'Integer', isArray: false } },
        { id: 'in_age', type: 'input', data: { variable: 'age', prompt: '' } },
        {
          id: 'if_age',
          type: 'if',
          data: {
            condition: 'age >= 18',
            trueBranch: [
              { id: 'out_can_vote', type: 'output', data: { expression: '"มีสิทธิเลือกตั้ง"', newline: true } }
            ],
            falseBranch: [
              { id: 'out_cannot_vote', type: 'output', data: { expression: '"ไม่มีสิทธิเลือกตั้ง"', newline: true } }
            ]
          }
        },
        { id: 'end_1', type: 'end', data: {} }
      ]
    }
  },
  {
    id: 'hello_world',
    titleTh: '2. แสดงข้อความทักทาย (แบบลำดับพื้นฐาน)',
    titleEn: '2. Hello World (Getting Started)',
    descTh: 'ผังงานแบบลำดับพื้นฐานแสดงข้อความต้อนรับออกทางหน้าจอคอนโซล',
    descEn: 'Basic flowchart printing a welcome message to the console output',
    category: 'basic',
    program: {
      id: 'root',
      name: 'Main',
      nodes: [
        { id: 'start_1', type: 'start', data: { name: 'Main' } },
        { id: 'comment_1', type: 'comment', data: { text: 'โปรแกรมพิมพ์ข้อความต้อนรับ' } },
        { id: 'out_1', type: 'output', data: { expression: '"สวัสดี! ยินดีต้อนรับสู่โปรแกรมจำลองผังงาน"', newline: true } },
        { id: 'end_1', type: 'end', data: {} }
      ]
    }
  },
  {
    id: 'sum_two_numbers',
    titleTh: '3. บวกเลข 2 จำนวน (แบบลำดับ)',
    titleEn: '3. Sum of Two Numbers (Sequence)',
    descTh: 'รับค่าตัวเลข 2 จำนวนจากผู้ใช้ แล้วคำนวณหาผลรวมและแสดงผลลัพธ์',
    descEn: 'Prompts user for numbers a and b, then calculates and prints their sum',
    category: 'basic',
    program: {
      id: 'root',
      name: 'Main',
      nodes: [
        { id: 'start_1', type: 'start', data: { name: 'Main' } },
        { id: 'dec_1', type: 'declare', data: { name: 'a, b, sum', varType: 'Integer', isArray: false } },
        { id: 'out_prompt_1', type: 'output', data: { expression: '"กรุณากรอกตัวเลขแรก (a):"', newline: true } },
        { id: 'in_1', type: 'input', data: { variable: 'a', prompt: 'กรุณากรอกค่า a:' } },
        { id: 'out_prompt_2', type: 'output', data: { expression: '"กรุณากรอกตัวเลขที่สอง (b):"', newline: true } },
        { id: 'in_2', type: 'input', data: { variable: 'b', prompt: 'กรุณากรอกค่า b:' } },
        { id: 'assign_1', type: 'assign', data: { variable: 'sum', expression: 'a + b' } },
        { id: 'out_res', type: 'output', data: { expression: '"ผลรวมของ " & a & " + " & b & " = " & sum', newline: true } },
        { id: 'end_1', type: 'end', data: {} }
      ]
    }
  },
  {
    id: 'odd_or_even',
    titleTh: '4. ตรวจสอบเลขคู่หรือคี่ (เงื่อนไข 2 ทางเลือก)',
    titleEn: '4. Odd or Even (If / Decision)',
    descTh: 'รับค่าตัวเลขจำนวนเต็ม แล้วตรวจสอบว่าหารด้วย 2 ลงตัวหรือไม่ด้วยตัวดำเนินการหารเอาเศษ (%)',
    descEn: 'Checks if an input integer is even or odd using the modulo (%) operator',
    category: 'condition',
    program: {
      id: 'root',
      name: 'Main',
      nodes: [
        { id: 'start_1', type: 'start', data: { name: 'Main' } },
        { id: 'dec_1', type: 'declare', data: { name: 'n', varType: 'Integer', isArray: false } },
        { id: 'out_prompt', type: 'output', data: { expression: '"กรุณากรอกตัวเลขจำนวนเต็ม:"', newline: true } },
        { id: 'in_1', type: 'input', data: { variable: 'n', prompt: 'ป้อนตัวเลข:' } },
        {
          id: 'if_1',
          type: 'if',
          data: {
            condition: 'n % 2 == 0',
            trueBranch: [
              { id: 'out_even', type: 'output', data: { expression: 'n & " เป็นเลขคู่"', newline: true } }
            ],
            falseBranch: [
              { id: 'out_odd', type: 'output', data: { expression: 'n & " เป็นเลขคี่"', newline: true } }
            ]
          }
        },
        { id: 'end_1', type: 'end', data: {} }
      ]
    }
  },
  {
    id: 'grade_multiway',
    titleTh: '5. ตัดเกรด A-F (เงื่อนไขหลายทางเลือก)',
    titleEn: '5. Grade Calculator A-F (Multi-way Nested If)',
    descTh: 'ตัวอย่างผังงานแบบเงื่อนไขหลายทางเลือก: รับคะแนนแล้วตัดเกรด A, B, C, D, F ด้วยเงื่อนไขซ้อนกัน',
    descEn: 'Multi-way conditional flowchart: reads score and determines grade A, B, C, D, or F using nested If branches',
    category: 'condition',
    program: {
      id: 'root',
      name: 'Main',
      nodes: [
        { id: 'start_1', type: 'start', data: { name: 'Main' } },
        { id: 'dec_score', type: 'declare', data: { name: 'score', varType: 'Integer', isArray: false } },
        { id: 'in_score', type: 'input', data: { variable: 'score', prompt: 'กรุณากรอกคะแนน (0-100):' } },
        {
          id: 'if_a',
          type: 'if',
          data: {
            condition: 'score >= 80',
            trueBranch: [
              { id: 'out_a', type: 'output', data: { expression: '"เกรด A"', newline: true } }
            ],
            falseBranch: [
              {
                id: 'if_b',
                type: 'if',
                data: {
                  condition: 'score >= 70',
                  trueBranch: [
                    { id: 'out_b', type: 'output', data: { expression: '"เกรด B"', newline: true } }
                  ],
                  falseBranch: [
                    {
                      id: 'if_c',
                      type: 'if',
                      data: {
                        condition: 'score >= 60',
                        trueBranch: [
                          { id: 'out_c', type: 'output', data: { expression: '"เกรด C"', newline: true } }
                        ],
                        falseBranch: [
                          {
                            id: 'if_d',
                            type: 'if',
                            data: {
                              condition: 'score >= 50',
                              trueBranch: [
                                { id: 'out_d', type: 'output', data: { expression: '"เกรด D"', newline: true } }
                              ],
                              falseBranch: [
                                { id: 'out_f', type: 'output', data: { expression: '"เกรด F"', newline: true } }
                              ]
                            }
                          }
                        ]
                      }
                    }
                  ]
                }
              }
            ]
          }
        },
        { id: 'end_1', type: 'end', data: {} }
      ]
    }
  },
  {
    id: 'max_of_three',
    titleTh: '6. หาค่ามากที่สุดจาก 3 จำนวน (เงื่อนไขต่อเนื่อง)',
    titleEn: '6. Maximum of 3 Numbers (Chained If)',
    descTh: 'รับค่าตัวเลข 3 จำนวน x, y, z แล้วเปรียบเทียบหาค่าที่มีค่าสูงสุด',
    descEn: 'Compares three numbers x, y, z to find and display the maximum value',
    category: 'condition',
    program: {
      id: 'root',
      name: 'Main',
      nodes: [
        { id: 'start_1', type: 'start', data: { name: 'Main' } },
        { id: 'dec_x', type: 'declare', data: { name: 'x', varType: 'Real', isArray: false } },
        { id: 'dec_y', type: 'declare', data: { name: 'y', varType: 'Real', isArray: false } },
        { id: 'dec_z', type: 'declare', data: { name: 'z', varType: 'Real', isArray: false } },
        { id: 'dec_max', type: 'declare', data: { name: 'maxVal', varType: 'Real', isArray: false } },
        { id: 'in_x', type: 'input', data: { variable: 'x', prompt: 'กรอก x:' } },
        { id: 'in_y', type: 'input', data: { variable: 'y', prompt: 'กรอก y:' } },
        { id: 'in_z', type: 'input', data: { variable: 'z', prompt: 'กรอก z:' } },
        { id: 'assign_init', type: 'assign', data: { variable: 'maxVal', expression: 'x' } },
        {
          id: 'if_y',
          type: 'if',
          data: {
            condition: 'y > maxVal',
            trueBranch: [
              { id: 'assign_y', type: 'assign', data: { variable: 'maxVal', expression: 'y' } }
            ],
            falseBranch: []
          }
        },
        {
          id: 'if_z',
          type: 'if',
          data: {
            condition: 'z > maxVal',
            trueBranch: [
              { id: 'assign_z', type: 'assign', data: { variable: 'maxVal', expression: 'z' } }
            ],
            falseBranch: []
          }
        },
        { id: 'out_res', type: 'output', data: { expression: '"ค่ามากที่สุดคือ: " & maxVal', newline: true } },
        { id: 'end_1', type: 'end', data: {} }
      ]
    }
  },
  {
    id: 'multiplication_table',
    titleTh: '7. ตารางสูตรคูณ (วนซ้ำแบบสำหรับ)',
    titleEn: '7. Multiplication Table (For Loop)',
    descTh: 'รับแม่สูตรคูณที่ต้องการ แล้วใช้การวนซ้ำแบบสำหรับตั้งแต่ 1 ถึง 12 เพื่อแสดงผลคูณ',
    descEn: 'Generates a multiplication table (1 to 12) for a given number using a For Loop',
    category: 'loop',
    program: {
      id: 'root',
      name: 'Main',
      nodes: [
        { id: 'start_1', type: 'start', data: { name: 'Main' } },
        { id: 'dec_num', type: 'declare', data: { name: 'num', varType: 'Integer', isArray: false } },
        { id: 'dec_i', type: 'declare', data: { name: 'i', varType: 'Integer', isArray: false } },
        { id: 'out_p', type: 'output', data: { expression: '"ต้องการดูสูตรคูณแม่ไหน? (เช่น 2, 5, 12):"', newline: true } },
        { id: 'in_num', type: 'input', data: { variable: 'num', prompt: 'ป้อนแม่สูตรคูณ:' } },
        { id: 'out_header', type: 'output', data: { expression: '"=== ตารางสูตรคูณแม่ " & num & " ==="', newline: true } },
        {
          id: 'for_loop',
          type: 'for',
          data: {
            variable: 'i',
            start: '1',
            end: '12',
            step: '1',
            direction: 'inc',
            body: [
              { id: 'out_line', type: 'output', data: { expression: 'num & " x " & i & " = " & (num * i)', newline: true } }
            ]
          }
        },
        { id: 'end_1', type: 'end', data: {} }
      ]
    }
  },
  {
    id: 'factorial',
    titleTh: '8. คำนวณค่าแฟกทอเรียล (วนซ้ำแบบระหว่าง)',
    titleEn: '8. Factorial Calculator (While Loop)',
    descTh: 'คำนวณ n! (เช่น 5! = 5 x 4 x 3 x 2 x 1 = 120) โดยใช้คำสั่งวนซ้ำแบบระหว่าง',
    descEn: 'Computes n! (e.g. 5! = 120) using a While Loop',
    category: 'loop',
    program: {
      id: 'root',
      name: 'Main',
      nodes: [
        { id: 'start_1', type: 'start', data: { name: 'Main' } },
        { id: 'dec_n', type: 'declare', data: { name: 'n', varType: 'Integer', isArray: false } },
        { id: 'dec_fact', type: 'declare', data: { name: 'fact', varType: 'Integer', isArray: false } },
        { id: 'dec_orig', type: 'declare', data: { name: 'origN', varType: 'Integer', isArray: false } },
        { id: 'out_p', type: 'output', data: { expression: '"กรุณากรอกเลข n เพื่อหาค่าแฟกทอเรียล (n!):"', newline: true } },
        { id: 'in_n', type: 'input', data: { variable: 'n', prompt: 'ป้อน n:' } },
        { id: 'assign_orig', type: 'assign', data: { variable: 'origN', expression: 'n' } },
        { id: 'assign_fact', type: 'assign', data: { variable: 'fact', expression: '1' } },
        {
          id: 'while_loop',
          type: 'while',
          data: {
            condition: 'n > 1',
            body: [
              { id: 'assign_mul', type: 'assign', data: { variable: 'fact', expression: 'fact * n' } },
              { id: 'assign_dec', type: 'assign', data: { variable: 'n', expression: 'n - 1' } }
            ]
          }
        },
        { id: 'out_res', type: 'output', data: { expression: '"ค่าของ " & origN & "! = " & fact', newline: true } },
        { id: 'end_1', type: 'end', data: {} }
      ]
    }
  },
  {
    id: 'number_guess_game',
    titleTh: '9. เกมทายตัวเลข (วนซ้ำแบบทำและสุ่มค่า)',
    titleEn: '9. Number Guessing Game (Do-While & Random)',
    descTh: 'คอมพิวเตอร์สุ่มตัวเลข 1 ถึง 20 ให้ผู้เล่นทายไปเรื่อยๆ จนกว่าจะถูกต้องด้วยคำสั่งวนซ้ำแบบทำ',
    descEn: 'Random number guessing game between 1 and 20 using Do-While Loop',
    category: 'advanced',
    program: {
      id: 'root',
      name: 'Main',
      nodes: [
        { id: 'start_1', type: 'start', data: { name: 'Main' } },
        { id: 'dec_secret', type: 'declare', data: { name: 'secret', varType: 'Integer', isArray: false } },
        { id: 'dec_guess', type: 'declare', data: { name: 'guess', varType: 'Integer', isArray: false } },
        { id: 'dec_tries', type: 'declare', data: { name: 'tries', varType: 'Integer', isArray: false } },
        { id: 'assign_sec', type: 'assign', data: { variable: 'secret', expression: 'random(20) + 1' } },
        { id: 'assign_tr', type: 'assign', data: { variable: 'tries', expression: '0' } },
        { id: 'out_welcome', type: 'output', data: { expression: '"=== ยินดีต้อนรับสู่เกมทายตัวเลข (1-20) ==="', newline: true } },
        {
          id: 'do_loop',
          type: 'do',
          data: {
            condition: 'guess != secret',
            body: [
              { id: 'out_ask', type: 'output', data: { expression: '"ทายตัวเลข 1 ถึง 20:"', newline: true } },
              { id: 'in_guess', type: 'input', data: { variable: 'guess', prompt: 'ใส่ตัวเลขที่คุณทาย:' } },
              { id: 'assign_tr_inc', type: 'assign', data: { variable: 'tries', expression: 'tries + 1' } },
              {
                id: 'if_low',
                type: 'if',
                data: {
                  condition: 'guess < secret',
                  trueBranch: [
                    { id: 'out_too_low', type: 'output', data: { expression: '"น้อยเกินไป! ลองใหม่อีกครั้ง"', newline: true } }
                  ],
                  falseBranch: [
                    {
                      id: 'if_high',
                      type: 'if',
                      data: {
                        condition: 'guess > secret',
                        trueBranch: [
                          { id: 'out_too_high', type: 'output', data: { expression: '"มากเกินไป! ลองใหม่อีกครั้ง"', newline: true } }
                        ],
                        falseBranch: []
                      }
                    }
                  ]
                }
              }
            ]
          }
        },
        { id: 'out_win', type: 'output', data: { expression: '"ถูกต้องแล้ว! ตัวเลขคือ " & secret & " (ทายไปทั้งหมด " & tries & " ครั้ง)"', newline: true } },
        { id: 'end_1', type: 'end', data: {} }
      ]
    }
  },
  {
    id: 'grade_calculator',
    titleTh: '10. ระบบคำนวณเกรดพร้อมเก็บค่า (เงื่อนไขซ้อน)',
    titleEn: '10. Grade Calculator with Variable (Nested If)',
    descTh: 'รับคะแนนสอบ 0-100 ประเมินเกรด A, B, C, D หรือ F เก็บในตัวแปรแล้วแสดงผล',
    descEn: 'Evaluates grades A, B, C, D, or F from a score between 0 and 100',
    category: 'condition',
    program: {
      id: 'root',
      name: 'Main',
      nodes: [
        { id: 'start_1', type: 'start', data: { name: 'Main' } },
        { id: 'dec_score', type: 'declare', data: { name: 'score', varType: 'Real', isArray: false } },
        { id: 'dec_grade', type: 'declare', data: { name: 'grade', varType: 'String', isArray: false } },
        { id: 'out_p', type: 'output', data: { expression: '"กรุณากรอกคะแนนสอบ (0 - 100):"', newline: true } },
        { id: 'in_score', type: 'input', data: { variable: 'score', prompt: 'ป้อนคะแนนสอบ:' } },
        {
          id: 'if_a',
          type: 'if',
          data: {
            condition: 'score >= 80',
            trueBranch: [
              { id: 'assign_a', type: 'assign', data: { variable: 'grade', expression: '"A"' } }
            ],
            falseBranch: [
              {
                id: 'if_b',
                type: 'if',
                data: {
                  condition: 'score >= 70',
                  trueBranch: [
                    { id: 'assign_b', type: 'assign', data: { variable: 'grade', expression: '"B"' } }
                  ],
                  falseBranch: [
                    {
                      id: 'if_c',
                      type: 'if',
                      data: {
                        condition: 'score >= 60',
                        trueBranch: [
                          { id: 'assign_c', type: 'assign', data: { variable: 'grade', expression: '"C"' } }
                        ],
                        falseBranch: [
                          {
                            id: 'if_d',
                            type: 'if',
                            data: {
                              condition: 'score >= 50',
                              trueBranch: [
                                { id: 'assign_d', type: 'assign', data: { variable: 'grade', expression: '"D"' } }
                              ],
                              falseBranch: [
                                { id: 'assign_f', type: 'assign', data: { variable: 'grade', expression: '"F"' } }
                              ]
                            }
                          }
                        ]
                      }
                    }
                  ]
                }
              }
            ]
          }
        },
        { id: 'out_res', type: 'output', data: { expression: '"คะแนน " & score & " ได้เกรด: " & grade', newline: true } },
        { id: 'end_1', type: 'end', data: {} }
      ]
    }
  },
  {
    id: 'array_average',
    titleTh: '11. คำนวณค่าเฉลี่ยด้วยอาร์เรย์',
    titleEn: '11. Array & Average Calculator',
    descTh: 'ใช้อาร์เรย์เก็บตัวเลข 5 จำนวน แล้วใช้การวนซ้ำแบบสำหรับหาผลรวมและคำนวณค่าเฉลี่ย',
    descEn: 'Stores 5 numbers in an array and computes their average using loops',
    category: 'advanced',
    program: {
      id: 'root',
      name: 'Main',
      nodes: [
        { id: 'start_1', type: 'start', data: { name: 'Main' } },
        { id: 'dec_arr', type: 'declare', data: { name: 'scores', varType: 'Real', isArray: true, arraySize: '5' } },
        { id: 'dec_i', type: 'declare', data: { name: 'i', varType: 'Integer', isArray: false } },
        { id: 'dec_total', type: 'declare', data: { name: 'total', varType: 'Real', isArray: false } },
        { id: 'dec_avg', type: 'declare', data: { name: 'avg', varType: 'Real', isArray: false } },
        { id: 'assign_init_total', type: 'assign', data: { variable: 'total', expression: '0' } },
        { id: 'out_p', type: 'output', data: { expression: '"=== ป้อนคะแนน 5 ตัวเลขเข้าสู่อาร์เรย์ ==="', newline: true } },
        {
          id: 'for_input',
          type: 'for',
          data: {
            variable: 'i',
            start: '0',
            end: '4',
            step: '1',
            direction: 'inc',
            body: [
              { id: 'out_idx', type: 'output', data: { expression: '"คะแนนคนที่ " & (i + 1) & ":"', newline: true } },
              { id: 'in_arr', type: 'input', data: { variable: 'scores[i]', prompt: 'ป้อนคะแนน:' } },
              { id: 'assign_sum', type: 'assign', data: { variable: 'total', expression: 'total + scores[i]' } }
            ]
          }
        },
        { id: 'assign_avg', type: 'assign', data: { variable: 'avg', expression: 'total / 5.0' } },
        { id: 'out_total', type: 'output', data: { expression: '"ผลรวมทั้งหมด = " & total', newline: true } },
        { id: 'out_avg', type: 'output', data: { expression: '"ค่าเฉลี่ย = " & avg', newline: true } },
        { id: 'end_1', type: 'end', data: {} }
      ]
    }
  },
  {
    id: 'turtle_star',
    titleTh: '12. วาดรูปดาว 5 แฉก (กราฟิกเต่า)',
    titleEn: '12. 5-Point Star (Turtle Graphics)',
    descTh: 'ใช้ลูปและคำสั่งกราฟิกเต่า (Forward / Turn) วาดรูปดาว 5 แฉกแบบเรียลไทม์บนกระดานเต่า',
    descEn: 'Draws a crisp 5-point star live on the Turtle Canvas using a For loop',
    category: 'turtle',
    program: {
      id: 'root',
      name: 'Main',
      nodes: [
        { id: 'start_1', type: 'start', data: { name: 'Main' } },
        { id: 'dec_i', type: 'declare', data: { name: 'i', varType: 'Integer', isArray: false } },
        { id: 't_clear', type: 'clear', data: {} },
        { id: 't_home', type: 'home', data: {} },
        { id: 't_pen', type: 'pen', data: { mode: 'down' } },
        {
          id: 'for_star',
          type: 'for',
          data: {
            variable: 'i',
            start: '1',
            end: '5',
            step: '1',
            direction: 'inc',
            body: [
              { id: 't_fwd', type: 'forward', data: { expression: '140' } },
              { id: 't_turn', type: 'turn', data: { direction: 'right', expression: '144' } }
            ]
          }
        },
        { id: 'out_done', type: 'output', data: { expression: '"วาดรูปดาว 5 แฉกเสร็จสิ้น!"', newline: true } },
        { id: 'end_1', type: 'end', data: {} }
      ],
      functions: []
    }
  },
  {
    id: 'virtual_file_io',
    titleTh: '13. บันทึกและอ่านไฟล์ข้อความ (File I/O)',
    titleEn: '13. Write & Read Text File (Virtual File I/O)',
    descTh: 'ทดลองเปิดไฟล์ เขียนข้อมูลหลายบรรทัด ปิดไฟล์ แล้วเปิดอ่านกลับมาแสดงผลจริงในระบบไฟล์จำลอง',
    descEn: 'Opens a virtual file, writes lines, closes it, then re-opens and reads each line back',
    category: 'files',
    program: {
      id: 'root',
      name: 'Main',
      nodes: [
        { id: 'start_1', type: 'start', data: { name: 'Main' } },
        { id: 'dec_line', type: 'declare', data: { name: 'line1, line2', varType: 'String', isArray: false } },
        { id: 'f_open_w', type: 'open', data: { filename: '"scores.txt"', mode: 'write' } },
        { id: 'f_w1', type: 'write', data: { expression: '"Alice: 95"' } },
        { id: 'f_w2', type: 'write', data: { expression: '"Bob: 88"' } },
        { id: 'f_close_w', type: 'close', data: { filename: '"scores.txt"' } },
        { id: 'f_open_r', type: 'open', data: { filename: '"scores.txt"', mode: 'read' } },
        { id: 'f_r1', type: 'read', data: { variable: 'line1' } },
        { id: 'f_r2', type: 'read', data: { variable: 'line2' } },
        { id: 'f_close_r', type: 'close', data: { filename: '"scores.txt"' } },
        { id: 'out_1', type: 'output', data: { expression: '"บรรทัดที่ 1: " & line1', newline: true } },
        { id: 'out_2', type: 'output', data: { expression: '"บรรทัดที่ 2: " & line2', newline: true } },
        { id: 'end_1', type: 'end', data: {} }
      ],
      functions: []
    }
  },
  {
    id: 'subroutine_call',
    titleTh: '14. การสร้างและเรียกใช้ฟังก์ชันย่อย (Subroutine Call)',
    titleEn: '14. Subroutine Call with Parameters',
    descTh: 'แยกการทำงานเป็นฟังก์ชันย่อย showSquare(n) พร้อมส่งพารามิเตอร์และรันผ่าน Call Stack จริง',
    descEn: 'Calls a custom subroutine showSquare(n) with arguments using a real lexical call stack',
    category: 'advanced',
    program: {
      id: 'root',
      name: 'Main',
      nodes: [
        { id: 'start_1', type: 'start', data: { name: 'Main' } },
        { id: 'dec_k', type: 'declare', data: { name: 'k', varType: 'Integer', isArray: false } },
        {
          id: 'for_k',
          type: 'for',
          data: {
            variable: 'k',
            start: '2',
            end: '5',
            step: '1',
            direction: 'inc',
            body: [
              { id: 'call_sq', type: 'call', data: { expression: 'showSquare(k)' } }
            ]
          }
        },
        { id: 'end_1', type: 'end', data: {} }
      ],
      functions: [
        {
          id: 'fn_showSquare',
          name: 'showSquare',
          params: [{ name: 'n', varType: 'Integer' }],
          nodes: [
            { id: 'fn_start', type: 'start', data: { name: 'showSquare' } },
            { id: 'fn_dec_sq', type: 'declare', data: { name: 'sq', varType: 'Integer', isArray: false } },
            { id: 'fn_assign', type: 'assign', data: { variable: 'sq', expression: 'n * n' } },
            { id: 'fn_out', type: 'output', data: { expression: 'n & " ^ 2 = " & sq', newline: true } },
            { id: 'fn_end', type: 'end', data: {} }
          ]
        }
      ]
    }
  }
];

// Bidirectional TH <-> EN dictionary for built-in preset strings (outputs, prompts, comments)
const PRESET_STRING_PAIRS = [
  ['"มีสิทธิเลือกตั้ง"', '"Eligible to vote"'],
  ['"ไม่มีสิทธิเลือกตั้ง"', '"Not eligible to vote"'],
  ['โปรแกรมพิมพ์ข้อความต้อนรับ', 'Print welcome message'],
  ['"สวัสดี! ยินดีต้อนรับสู่โปรแกรมจำลองผังงาน"', '"Hello! Welcome to Flowchart Simulator"'],
  ['"กรุณากรอกตัวเลขแรก (a):"', '"Enter first number (a):"'],
  ['กรุณากรอกค่า a:', 'Enter value for a:'],
  ['"กรุณากรอกตัวเลขที่สอง (b):"', '"Enter second number (b):"'],
  ['กรุณากรอกค่า b:', 'Enter value for b:'],
  ['"ผลรวมของ " & a & " + " & b & " = " & sum', '"Sum of " & a & " + " & b & " = " & sum'],
  ['"กรุณากรอกตัวเลขจำนวนเต็ม:"', '"Enter an integer:"'],
  ['ป้อนตัวเลข:', 'Enter a number:'],
  ['n & " เป็นเลขคู่"', 'n & " is an even number"'],
  ['n & " เป็นเลขคี่"', 'n & " is an odd number"'],
  ['กรุณากรอกคะแนน (0-100):', 'Enter score (0-100):'],
  ['"เกรด A"', '"Grade A"'],
  ['"เกรด B"', '"Grade B"'],
  ['"เกรด C"', '"Grade C"'],
  ['"เกรด D"', '"Grade D"'],
  ['"เกรด F"', '"Grade F"'],
  ['กรอก x:', 'Enter x:'],
  ['กรอก y:', 'Enter y:'],
  ['กรอก z:', 'Enter z:'],
  ['"ค่ามากที่สุดคือ: " & maxVal', '"Maximum value is: " & maxVal'],
  ['"ต้องการดูสูตรคูณแม่ไหน? (เช่น 2, 5, 12):"', '"Which multiplication table? (e.g. 2, 5, 12):"'],
  ['ป้อนแม่สูตรคูณ:', 'Enter multiplier:'],
  ['"=== ตารางสูตรคูณแม่ " & num & " ==="', '"=== Multiplication Table for " & num & " ==="'],
  ['"กรุณากรอกเลข n เพื่อหาค่าแฟกทอเรียล (n!):"', '"Enter n to calculate factorial (n!):"'],
  ['ป้อน n:', 'Enter n:'],
  ['"ค่าของ " & origN & "! = " & fact', '"Factorial of " & origN & "! = " & fact'],
  ['"=== ยินดีต้อนรับสู่เกมทายตัวเลข (1-20) ==="', '"=== Number Guessing Game (1-20) ==="'],
  ['"ทายตัวเลข 1 ถึง 20:"', '"Guess a number from 1 to 20:"'],
  ['ใส่ตัวเลขที่คุณทาย:', 'Enter your guess:'],
  ['"น้อยเกินไป! ลองใหม่อีกครั้ง"', '"Too low! Try again"'],
  ['"มากเกินไป! ลองใหม่อีกครั้ง"', '"Too high! Try again"'],
  ['"ถูกต้องแล้ว! ตัวเลขคือ " & secret & " (ทายไปทั้งหมด " & tries & " ครั้ง)"', '"Correct! The number is " & secret & " (" & tries & " tries)"'],
  ['"กรุณากรอกคะแนนสอบ (0 - 100):"', '"Enter exam score (0 - 100):"'],
  ['ป้อนคะแนนสอบ:', 'Enter exam score:'],
  ['"คะแนน " & score & " ได้เกรด: " & grade', '"Score " & score & " -> Grade: " & grade'],
  ['"=== ป้อนคะแนน 5 ตัวเลขเข้าสู่อาร์เรย์ ==="', '"=== Enter 5 scores into the array ==="'],
  ['"คะแนนคนที่ " & (i + 1) & ":"', '"Score #" & (i + 1) & ":"'],
  ['ป้อนคะแนน:', 'Enter score:'],
  ['"ผลรวมทั้งหมด = " & total', '"Total = " & total'],
  ['"ค่าเฉลี่ย = " & avg', '"Average = " & avg'],
  ['"วาดรูปดาว 5 แฉกเสร็จสิ้น!"', '"5-point star drawing complete!"'],
  ['"บรรทัดที่ 1: " & line1', '"Line 1: " & line1'],
  ['"บรรทัดที่ 2: " & line2', '"Line 2: " & line2']
];

export function translatePresetString(str, targetLang) {
  if (!str) return str;
  const fromIdx = targetLang === 'en' ? 0 : 1;
  const toIdx = targetLang === 'en' ? 1 : 0;
  for (const pair of PRESET_STRING_PAIRS) {
    if (pair[fromIdx] === str) return pair[toIdx];
  }
  return str;
}

export function localizeProgramInPlace(program, targetLang) {
  if (!program || !Array.isArray(program.nodes)) return program;
  const walk = (nodes) => {
    for (const node of nodes || []) {
      if (node.data) {
        if (typeof node.data.prompt === 'string') {
          node.data.prompt = translatePresetString(node.data.prompt, targetLang);
        }
        if (typeof node.data.expression === 'string') {
          node.data.expression = translatePresetString(node.data.expression, targetLang);
        }
        if (typeof node.data.text === 'string') {
          node.data.text = translatePresetString(node.data.text, targetLang);
        }
        if (node.type === 'if') {
          walk(node.data.trueBranch);
          walk(node.data.falseBranch);
        } else if (node.type === 'while' || node.type === 'for' || node.type === 'do') {
          walk(node.data.body);
        }
      }
    }
  };
  walk(program.nodes);
  for (const fn of program.functions || []) {
    walk(fn.nodes);
  }
  return program;
}

export function getLocalizedProgram(example, targetLang = 'th') {
  const cloned = JSON.parse(JSON.stringify(example.program));
  return localizeProgramInPlace(cloned, targetLang);
}
