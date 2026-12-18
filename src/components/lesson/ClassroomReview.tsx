import type { LiveSessionMetrics, VoteChartDatum, WordCloudItem } from '../../lib/liveAnalytics';
import type { ClassroomRecap } from '../../types/lesson';

interface ReviewProps {
  recap: ClassroomRecap;
  sections: { key: string; title: string; data: VoteChartDatum[]; totalVotes: number; missing: boolean }[];
  words: WordCloudItem[];
  messages: number;
  manual?: boolean;
  metrics?: LiveSessionMetrics;
  onContinue?: () => void;
}

export default function ClassroomReview({
  recap, sections, words, messages, manual, metrics, onContinue,
}: ReviewProps) {
  const hasRecords = messages > 0 || sections.some(sec => sec.totalVotes > 0);
  const heading = !hasRecords ? recap.title : manual ? '课堂记录' : '现场统计';
  return (
    <div className="lesson-stage lesson-recap live-analytics-stage" onClick={e => e.stopPropagation()}>
      <div className="lesson-chapter">{recap.chapter}</div>
      <header>
        <h2>{heading}</h2>
        {metrics && !manual && <p>{metrics.totalAttendance} 人到场&emsp;{metrics.voteParticipants} 人投票&emsp;{metrics.danmakuParticipants} 人发言</p>}
        {manual && <p>教师记录&emsp;·&emsp;举手计票与口头分享</p>}
      </header>
      {hasRecords ? (
        <div className="lesson-recap-columns">
          <section className="lesson-recap-messages">
            <h3>{manual ? '同学们的发言' : '课堂弹幕'} <small>{messages} 条</small></h3>
            <div>
              {words.map(({ text, weight }, i) => <span key={text} className={i < 3 ? 'prominent' : ''}>
                {text}{weight > 1 && <b> × {weight}</b>}
              </span>)}
              {!words.length && <p>{recap.prompt}</p>}
            </div>
          </section>
          <div className="lesson-recap-charts">
            {sections.map(section => <section key={section.key} className="live-analytics-chart-card">
              <h3>{section.title} <small>{section.totalVotes ? '共 ' + section.totalVotes + ' 票' : '暂无票数'}</small></h3>
              {section.data.map((datum, i) => (
                <div className="lesson-recap-bar" key={i}>
                  <span>{datum.label}</span>
                  <div><i style={{ width: 100 * datum.value / (section.totalVotes || 1) + '%', animationDelay: i * .1 + 's' }} /></div>
                  <b>{datum.value}</b>
                </div>
              ))}
            </section>)}
          </div>
        </div>
      ) : (
        <div className="lesson-recap-prompt">
          <p>{recap.prompt}</p>
          {recap.questions.map((q,i) => <h3 key={i}><span>0{i+1}</span>{q}</h3>)}
        </div>
      )}
      <svg viewBox="0 0 1920 300" className="lesson-foothills" aria-hidden="true">
        <path d="M0 244 112 199 154 210 289 159 358 169 530 70 615 94 687 58 766 129 893 164 1128 123 1190 141 1349 87 1415 107 1586 35 1647 55 1743 5 1920 65V300H0Z" fill="#986032" opacity=".14"/>
        <path d="M0 160 97 132 259 193 436 143 520 170 647 114 717 147 845 120 1018 206 1093 190 1328 226 1506 127 1663 170 1920 90V300H0Z" fill="#854020" opacity=".15"/>
        <path d="M0 194 71 182 267 245 339 216 474 240 641 209 773 225 878 192 1111 269 1273 227 1459 217 1661 118 1783 141 1920 98V300H0Z" fill="#702316" opacity=".25"/>
      </svg>
      {onContinue && <nav className="lesson-controls">
        <button className="lesson-next live-analytics-continue" type="button" onClick={onContinue}>
          {recap.next}<span>→</span>
        </button>
      </nav>}
    </div>
  );
}
