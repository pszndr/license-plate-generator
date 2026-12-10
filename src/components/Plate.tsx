import "./Plate.css";

type PlateProps = {
  plate?: string;
  country?: string;
  code?: string;
};

export default function Plate({
  plate = "",
  country = "",
  code = ""
}: PlateProps) {
  return (
    <div className="plate">
      <div className="plate-band">
        <span className="plate-country">{country}</span>
        {code && (
          <img className="plate-flag" src={`/flags/${code}.svg`} alt="" />
        )}
      </div>
      <div className="plate-number">{plate}</div>
    </div>
  );
}
