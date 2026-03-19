const Stat = ({ text, accent = false }: { text: string; accent?: boolean }) => (
  <span className={accent ? "font-semibold text-blue-600" : "text-gray-700"}>{text}</span>
);

export default Stat;
