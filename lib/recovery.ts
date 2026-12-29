/** The keys are stored with each answer, so do not change or reuse them. */
export const QUESTIONS: Record<string, string> = {
  first_school: 'What was the name of your first school?',
  childhood_friend: 'What was the first name of your best childhood friend?',
  first_teacher: 'Which teacher do you remember most from primary school?',
  first_phone: 'What was the model of your first phone?',
  first_job: 'In which town was your first job?',
  first_trip: 'Where did you go on your first long trip?',
  first_film: 'What was the first film you saw in a cinema?',
  childhood_street: 'What was the name of the street you grew up on?',
  grandparent_town: 'In which village or town did your grandparents live?',
};

export const REPLIES: Record<string, string> = {
  no_match: 'That did not match. Check the email, the question and the answer. If you can, add another answer.',
  locked: 'There were too many tries. Wait a day, or ask the library owner for help.',
  weak_password: 'Choose a password of 8 to 72 characters.',
  wrong_password: 'The password is wrong.',
  bad_answers: 'Choose 3 different questions and answer each one.',
};
