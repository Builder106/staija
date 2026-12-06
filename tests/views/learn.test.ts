import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';

vi.mock('vue-router', () => ({
  RouterLink: {
    props: ['to'],
    template: '<a :href="typeof to === \'string\' ? to : JSON.stringify(to)"><slot /></a>',
  },
  useRoute: () => ({
    params: { slug: 'stepup-foundations', id: 'sub-1', studentId: 'student-1' },
    query: { course: 'stepup-foundations' },
  }),
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock('../../src/config/firebase.ts', () => ({
  auth: { currentUser: { uid: 'u1' } },
  db: {},
  storage: {},
  functions: {},
}));

const mockAuthenticated = ref(true);
const mockIsStudent = ref(true);

vi.mock('../../src/composables/useAuth', () => ({
  useAuth: () => ({
    user: ref({ uid: 'u1', email: 'amara@staija.org', displayName: 'Amara Okafor' }),
    displayName: ref('Amara Okafor'),
    isAuthenticated: mockAuthenticated,
  }),
}));

vi.mock('../../src/composables/usePermissions', () => ({
  usePermissions: () => ({
    isAdmin: ref(false),
    isStaff: ref(false),
    isMentor: ref(false),
    isStudent: mockIsStudent,
    isAlumni: ref(false),
  }),
}));

vi.mock('../../src/services/firebase', () => ({
  AuthService: {
    getCurrentUser: () => ({ uid: 'mentor-1' }),
  },
  MentorService: {
    getAssignedStudents: vi.fn().mockResolvedValue([
      {
        id: 'assign-1',
        mentorId: 'mentor-1',
        studentId: 'student-1',
        program: 'stepup_scholars',
        student: {
          uid: 'student-1',
          displayName: 'Chidi Nwosu',
          email: 'chidi@staija.org',
        },
      },
    ]),
  },
}));

vi.mock('@iconify/vue', () => ({ Icon: { template: '<span />' } }));

vi.mock('../../src/services/mentor', () => ({
  MentorService: {
    getStudentProfile: vi.fn().mockResolvedValue({
      uid: 'student-1',
      displayName: 'Chidi Nwosu',
      email: 'chidi@staija.org',
    }),
    getAssignment: vi.fn().mockResolvedValue({ id: 'a1' }),
    getFeedbackForStudent: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock('../../src/services/learn', () => ({
  CourseService: {
    getCourseBySlug: vi.fn().mockResolvedValue({
      slug: 'stepup-foundations',
      title: 'StepUp Research Foundations',
      summary: 'Foundational research skills.',
      modules: [{ sys: { id: 'm1' } }],
    }),
    getModulesForCourse: vi.fn().mockResolvedValue([
      {
        slug: 'foundations',
        title: 'Research Methodology',
        summary: 'Asking testable questions.',
        lessons: [{ sys: { id: 'l1' } }],
        assignments: [{ sys: { id: 'asg1' } }],
      },
    ]),
    getLessonsForModule: vi.fn().mockResolvedValue([
      { slug: 'research-methodology', title: 'What is research methodology?', estimatedMinutes: 25 },
    ]),
    getAssignmentsForModule: vi.fn().mockResolvedValue([
      { slug: 'research-proposal', title: 'Draft research proposal', submissionType: 'text_or_file' },
    ]),
  },
  CohortService: {
    getCohort: vi.fn().mockResolvedValue({ id: 'c1', name: 'Spring 2026' }),
  },
  EnrollmentService: {
    getActiveForStudent: vi.fn().mockResolvedValue([
      {
        id: 'enr-1',
        studentId: 'u1',
        cohortId: 'c1',
        courseSlug: 'stepup-foundations',
        program: 'stepup_scholars',
        status: 'active',
      },
    ]),
  },
  ProgressService: {
    subscribeProgressForEnrollment: vi.fn((_eid, _sid, cb: (rows: unknown[]) => void) => {
      cb([{ id: 'p1', lessonSlug: 'research-methodology', status: 'completed' }]);
      return () => {};
    }),
  },
  SessionService: {
    upcomingForCohort: vi.fn().mockResolvedValue([]),
  },
  SubmissionService: {
    getSubmission: vi.fn().mockResolvedValue({
      id: 'sub-1',
      assignmentSlug: 'research-proposal',
      enrollmentId: 'enr-1',
      studentId: 'u1',
      status: 'graded',
      grade: 94,
      mentorComment: 'Well scoped.',
      submittedAt: new Date('2026-11-29T12:00:00Z'),
    }),
    subscribeMentorQueue: vi.fn((_uid: string, cb: (rows: unknown[]) => void) => {
      cb([{ studentId: 'student-1' }, { studentId: 'student-1' }]);
      return () => {};
    }),
  },
  QuizService: {
    getQuizById: vi.fn().mockResolvedValue({
      id: 'q1',
      slug: 'q1',
      title: 'Methodology check',
      passThresholdPercent: 75,
      questions: [
        {
          id: 'item1',
          questionText: 'What makes a claim testable?',
          options: [
            { id: 'a', text: 'Measurable outcomes' },
            { id: 'b', text: 'Unstated assumptions' },
          ],
        },
      ],
    }),
    getQuizBySlug: vi.fn().mockResolvedValue(null),
    getAttemptsForStudent: vi.fn().mockResolvedValue([]),
  },
  toMillis: (value: Date | number) => (value instanceof Date ? value.getTime() : value),
  completionFraction: (progress: Array<{ status: string }>, total: number) =>
    total > 0 ? progress.filter((p) => p.status === 'completed').length / total : 0,
}));

vi.mock('mermaid', () => ({
  default: {
    initialize: vi.fn(),
    render: vi.fn().mockResolvedValue({ svg: '<svg><g /></svg>' }),
  },
}));

vi.mock('jsxgraph', () => ({
  default: {
    JSXGraph: {
      initBoard: vi.fn(() => ({ create: vi.fn(), resizeContainer: vi.fn(), setBoundingBox: vi.fn() })),
      freeBoard: vi.fn(),
    },
  },
}));

import JsxGraphViewer from '../../src/components/learn/JsxGraphViewer.vue';
import MermaidViewer from '../../src/components/learn/MermaidViewer.vue';
import QuizRunner from '../../src/components/learn/QuizRunner.vue';
import CourseHome from '../../src/views/learn/CourseHome.vue';
import SubmissionDetail from '../../src/views/learn/SubmissionDetail.vue';
import MentorDashboard from '../../src/views/mentor/MentorDashboard.vue';
import PlaceIndex from '../../src/views/PlaceIndex.vue';

describe('LMS redesigned views and components', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('renders CourseHome with pipe-separated assignment metadata and progressbar', async () => {
    const wrapper = mount(CourseHome);
    await flushPromises();

    expect(wrapper.find('h1').text()).toBe('StepUp Research Foundations');
    expect(wrapper.find('[role="progressbar"]').attributes('aria-valuenow')).toBe('100');
    expect(wrapper.text()).toContain('Assignment | text or file');
    expect(wrapper.text()).not.toContain('·');
    wrapper.unmount();
  });

  it('renders SubmissionDetail with definition-list status rows and no pill badges', async () => {
    const wrapper = mount(SubmissionDetail);
    await flushPromises();

    expect(wrapper.find('h1').text().toLowerCase()).toBe('research proposal');
    expect(wrapper.findAll('dl dt').map((el) => el.text())).toEqual([
      'Status',
      'Submitted',
      'Grade',
    ]);
    expect(wrapper.findAll('.rounded-full')).toHaveLength(0);
    wrapper.unmount();
  });

  it('renders QuizRunner with semantic fieldset and brand-violet selection state', async () => {
    const wrapper = mount(QuizRunner, {
      props: { quizId: 'q1', lessonSlug: 'research-methodology', enrollmentId: 'enr-1', studentId: 'u1' },
    });
    await flushPromises();

    expect(wrapper.find('h2').text()).toBe('Methodology check');
    expect(wrapper.find('fieldset legend').text()).toContain('What makes a claim testable?');
    expect(wrapper.findAll('.rounded-full')).toHaveLength(0);
    wrapper.unmount();
  });

  it('draws MermaidViewer in the LMS palette and keeps JsxGraphViewer legible', async () => {
    const mermaidWrapper = mount(MermaidViewer, { props: { code: 'graph TD\nA-->B' } });
    await flushPromises();
    expect(mermaidWrapper.find('figure.mermaid-figure').exists()).toBe(true);
    expect(mermaidWrapper.find('figcaption').text()).toBe('Diagram');
    expect(mermaidWrapper.html()).not.toContain('bg-ink-static');
    mermaidWrapper.unmount();

    const jsxWrapper = mount(JsxGraphViewer, {
      props: {
        spec: {
          title: 'Linear',
          elements: [{ kind: 'point', coords: [0, 0], name: 'O' }],
        },
      },
    });
    await flushPromises();
    expect(jsxWrapper.html()).toContain('bg-white text-ink-static');
    jsxWrapper.unmount();
  });

  it('renders MentorDashboard with pipe-separated ungraded counts and no pill badges', async () => {
    const wrapper = mount(MentorDashboard);
    await flushPromises();

    expect(wrapper.find('h1').text()).toBe('Hi, Amara.');
    expect(wrapper.text()).toContain('Mentor portal | 1 student | 2 ungraded submissions');
    expect(wrapper.text()).toContain('Chidi Nwosu');
    expect(wrapper.text()).toContain('2 ungraded');
    expect(wrapper.findAll('.rounded-full')).toHaveLength(0);
    wrapper.unmount();
  });

  it('surfaces the student LMS link in PlaceIndex when authenticated', async () => {
    mockAuthenticated.value = true;
    mockIsStudent.value = true;
    const wrapper = mount(PlaceIndex, {
      global: {
        stubs: {
          search: { template: '<div class="search-stub"><slot /></div>' },
        },
      },
    });
    await flushPromises();

    expect(wrapper.html()).toContain('href="/learn"');
    expect(wrapper.html()).toContain('href="/account/settings"');
    expect(wrapper.text()).toContain('Learning portal');

    mockAuthenticated.value = false;
    await flushPromises();
    expect(wrapper.html()).toContain('href="/login"');
    wrapper.unmount();
  });
});
