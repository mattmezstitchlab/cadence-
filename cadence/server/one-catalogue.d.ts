export type ModelPage={id:string;name:string};
export type ModelSection={kind:string;page:string;name:string;source?:string};
export type OneModel={id:string;name:string;version:string;author:string;license:string;universe:string;group:'invitations'|'formats'|'metiers';description:string;keywords:string;family:string|null;style:string|null;sourceUniverse:string;cover:string;sourceCover:string;sourceCoverSha256:string;coverSha256:string;occasionIds:string[];pages:ModelPage[];sections:ModelSection[];instruments:{id:string;version:string}[];focus:string[];fields:string[];serviceSuggestions:string[];taskSuggestions:string[]};
declare const catalogue:{format:string;source:{repo:string;commit:string;path:string};universes:{id:string;name:string;description:string;version:string;license:string;author:string;pages:ModelPage[];instruments:{id:string;version:string;contract:string}[]}[];occasions:{id:string;name:string;focus:string[]}[];models:OneModel[]};
export default catalogue;
